"""Optional browser regression suite. Run from the project root with Playwright."""
import functools
import http.server
import json
import os
from pathlib import Path
import sys
import tempfile
import threading
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts.prepare_site import prepare


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(page, url):
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("response", lambda res: errors.append(res.url) if res.status >= 400 else None)

    def route(request):
        if request.request.url.startswith(url):
            return request.continue_()
        if request.request.resource_type == "image":
            return request.fulfill(path="branding/og-preview.jpg")
        return request.abort()

    page.route("**/*", route)
    page.set_default_timeout(6500)
    page.goto(url)
    page.wait_for_selector(".transmissions")
    assert page.locator(".shortcut").count() == 4
    trigger = page.locator(".appearance-trigger")
    for theme in ("fluent", "metro", "classic"):
        for effect in ("turnstile", "slide"):
            trigger.click()
            for option in (theme, effect):
                page.locator(f'#appearance [value="{option}"] + span').click()
            page.keyboard.press("Escape")
            assert page.locator("#appearance").is_hidden()
            assert page.evaluate("document.documentElement.dataset.theme") == theme
            assert page.evaluate("localStorage.getItem('lk-effect')") == effect
            page.mouse.move(5, 5)
            page.wait_for_function("""Array.from(document.querySelectorAll('.tile-face'))
                .some(e=>e.getAnimations().length > 0)""")
            transforms = page.evaluate("""Array.from(document.querySelectorAll('.tile-face'))
              .flatMap(e=>e.getAnimations().flatMap(a=>a.effect.getKeyframes().map(k=>k.transform)))""")
            assert len(transforms) == 4 and all(
                ('rotate' if effect == 'turnstile' else 'translate') in t for t in transforms
            ), transforms
            page.wait_for_function("document.querySelectorAll('.tile-face:not([hidden])').length === 4")
            print(theme, effect, 'OK', flush=True)

    page.locator(".tile-bar .pause-motion").click()
    page.reload()
    assert page.evaluate('document.documentElement.dataset.still') == 'true'
    page.locator(".tile-bar .pause-motion").click()
    page.emulate_media(reduced_motion="reduce")
    page.wait_for_function("document.documentElement.dataset.still === 'true'")
    assert not page.locator('.tile-bar .pause-motion').is_visible()
    for language in ('es-419', 'ja', 'de', 'en'):
        page.select_option('.lang-switch', language)
        assert page.locator('html').get_attribute('lang') == language
        for width in (320, 390, 768, 1024, 1440):
            page.set_viewport_size({'width': width, 'height': 940})
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (language, width)
    page.emulate_media(reduced_motion='no-preference')
    trigger.click()
    page.locator('[value=metro] + span').click()
    page.locator('[value=turnstile] + span').click()
    page.keyboard.press('Escape')
    page.locator('.transmissions').click()
    page.wait_for_selector('.card')
    assert page.evaluate('document.documentElement.dataset.theme') == 'metro'
    assert page.evaluate("localStorage.getItem('lk-effect')") == 'turnstile'
    assert page.locator('.card').count() == 20
    assert page.locator('meta[name=referrer]').get_attribute('content') == 'no-referrer'
    page.mouse.move(2, 2)
    gallery = page.locator('.card:has(.gallery-preview)').first
    gallery.scroll_into_view_if_needed()
    page.wait_for_function("""document.querySelector('.gallery-preview [data-position]')
        .textContent.startsWith('2 /')""", timeout=12000)
    assert page.evaluate("""() => {
        const cards = Array.from(document.querySelectorAll('.card'), c=>c.getBoundingClientRect());
        return !cards.some((a,i)=>cards.slice(i+1).some(b=>a.left===b.left && b.top < a.bottom));
    }""")
    gallery.press('Enter')
    page.wait_for_selector('#detail[open]')
    assert page.locator('.is-read').count() == 1
    page.locator('#content .attachment').first.click()
    page.wait_for_selector('#lightbox[open]')
    page.keyboard.press('ArrowRight')
    assert page.locator('#light-count').inner_text().startswith('2 /')
    page.locator('#light-close').click()
    page.wait_for_selector('#lightbox', state='hidden')
    page.locator('#close').click()
    page.wait_for_selector('#detail', state='hidden')
    page.evaluate("scrollTo({top:document.body.scrollHeight,behavior:'instant'})")
    page.wait_for_function("document.querySelectorAll('.card').length >= 40")
    page.evaluate("window.originalCard=document.querySelector('.card')")
    page.set_viewport_size({"width": 390, "height": 844})
    assert page.evaluate("originalCard===document.querySelector('.card')")
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('#mark-all-read').click()
    page.locator('#activity').click()
    assert page.locator('.activity-tile strong').nth(2).inner_text() == '1'
    page.locator('#activity-close').click()
    page.locator('[data-value=square]').click()
    page.wait_for_selector('#gallery.square')
    page.locator('#channels button').nth(1).click()
    assert 'channel=Ananta' in page.url
    assert page.locator('.card').count() == 20
    page.locator('.card .actions button span').first.click()
    assert not page.locator('#detail').is_visible()
    page.locator('#saved').click()
    assert page.locator('.card').count() == 1
    page.locator('.card .actions button').nth(1).click()
    assert page.locator('#share-dialog input').count() == 3
    page.keyboard.press('Escape')
    page.locator('#health').click()
    page.wait_for_selector('#health-dialog[open]')
    assert not errors, errors
    print('Archive, focus, media, preferences and responsive checks OK')


def main():
    with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
        prepare(Path(folder))
        # Stabilize the UI checks when a live feed rotates out of the hot window.
        # Only the disposable copy changes, never the tracked snapshot.
        file = Path(folder) / "archive/feeds.json"
        snapshot = json.loads(file.read_text(encoding="utf8"))
        items = snapshot["posts"]
        if len(items) < 40 or not any(len(p["media"]) > 1 for p in items[:20]) or sum(
                p["channel"] == "Ananta" for p in items) < 20:
            snapshot["posts"] = [
                {"id": str(i), "channel": "Ananta", "text": f"Gallery {i}",
                 "link": f"https://x.com/Ananta_EN/status/{i + 1}",
                 "rss_provider": "https://xitter.cf/",
                 "media": [{"type": "image", "url": f"https://example.org/{n}.jpg"}
                           for n in range(3 if i == 0 else 1)]}
                for i in range(44)
            ]
            file.write_text(json.dumps(snapshot), encoding="utf8")
        server = http.server.ThreadingHTTPServer(('127.0.0.1', 0),
            functools.partial(QuietHandler, directory=folder))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
        try:
            check(browser.new_page(viewport={"width": 1440, "height": 960}, locale="en-US"),
                  f"http://127.0.0.1:{server.server_port}/")
        finally:
            browser.close()
            server.shutdown()
            server.server_close()


if __name__ == '__main__':
    main()
