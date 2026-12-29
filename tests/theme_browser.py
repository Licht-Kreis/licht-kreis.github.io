"""Verify theme defaults, rendering cost and accessibility on the staged site."""
import functools
import http.server
import os
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright
from browser_wait import until
from planner_browser import Quiet, prepare


def check(browser, base):
    page = browser.new_page(viewport={"width": 1440, "height": 900}, locale="en-US")
    page.set_default_timeout(6500)
    failures = []
    page.on("pageerror", lambda error: failures.append(str(error)))

    def route(request):
        if request.request.url.startswith(base):
            return request.continue_()
        if request.request.resource_type == "image":
            return request.fulfill(path="branding/og-preview.jpg")
        return request.abort()

    page.route("**/*", route)
    page.add_init_script("""{
        const clear = CanvasRenderingContext2D.prototype.clearRect;
        window.waveFrames = 0;
        CanvasRenderingContext2D.prototype.clearRect = function(...args) {
            if (this.canvas.closest('.ambient')) window.waveFrames++;
            return clear.apply(this, args);
        };
    }""")
    routes = [("", ".shortcut"), ("archive/", ".card"), ("archive/banners/", "#results[aria-busy=false]")]
    for path, selector in routes:
        page.goto(base + path)
        page.wait_for_selector(selector)
        assert page.get_attribute("html", "data-theme") == "metro"
        assert page.locator("input[name=theme]").evaluate_all("els=>els.map(e=>e.value)") == ["metro", "fluent"]
        assert page.input_value("input[name=theme]:checked") == "metro"
        assert page.evaluate("localStorage.getItem('lk-theme')") is None
    page.evaluate("localStorage.setItem('lk-theme','invalid')")
    page.reload()
    assert page.get_attribute("html", "data-theme") == "metro"

    assert page.evaluate("localStorage.getItem('lk-theme')") is None
    for theme in ("fluent", "metro"):
        page.click(".appearance-trigger")
        page.click(f"#appearance [value={theme}] + span")
        page.keyboard.press("Escape")
        for path, selector in routes:
            page.goto(base + path)
            page.wait_for_selector(selector)
            assert page.get_attribute("html", "data-theme") == theme
            assert page.evaluate("""() => ![...document.querySelectorAll('body *')].some(
                n => getComputedStyle(n).backdropFilter?.includes('blur('))""")
            until(page, """document.querySelector('.ambient').dataset.running === 'true'""")
            if theme == "fluent":
                until(page, "window.waveFrames > 2")
                assert page.evaluate("() => {const c=document.querySelector('.ambient canvas'); return c.width*c.height < 1610000}")
            else:
                until(page, "document.querySelectorAll('.ambient i').length > 0")
                assert page.locator(".ambient i").count() <= 24
                assert page.evaluate("window.waveFrames") == 0
            if path == "archive/":
                page.click("#health")
                until(page, """document.querySelector('.ambient').dataset.running === 'false'""")
                count = page.evaluate("window.waveFrames")
                page.wait_for_timeout(200)
                assert count == page.evaluate("window.waveFrames")
                page.keyboard.press("Escape")
                page.wait_for_selector("#health-dialog", state="hidden")
            page.click(".appearance-trigger")
            page.click("#appearance .pause-motion")
            page.keyboard.press("Escape")
            page.reload()
            page.wait_for_selector(selector)
            assert page.get_attribute("html", "data-still") == "true"
            assert page.evaluate("document.getAnimations().length") == 0
            count = page.evaluate("window.waveFrames")
            page.wait_for_timeout(200)
            assert count == page.evaluate("window.waveFrames")
            assert not page.locator(".ambient i").count()
            for width in (320, 390, 768, 1440):
                page.set_viewport_size({"width": width, "height": 900})
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (path, theme, width)
            page.click(".appearance-trigger")
            page.click("#appearance .pause-motion")
            page.keyboard.press("Escape")
            until(page, """document.querySelector('.ambient').dataset.running === 'true'""")
            if path == "":
                page.mouse.move(1, 1)
                until(page, """[...document.querySelectorAll('.tile-face')]
                    .some(el => el.getAnimations().length > 0)""")
            page.emulate_media(reduced_motion="reduce")
            until(page, "document.documentElement.dataset.still === 'true'")
            until(page, "document.getAnimations().length === 0")
            page.emulate_media(reduced_motion="no-preference")
            until(page, "document.documentElement.dataset.still === 'false'")
        page.goto(base)
        page.set_viewport_size({"width":390, "height":850})
        page.click("#menu-toggle")
        page.click("a[href='#communities']")
        page.wait_for_url("**/#communities")
        page.wait_for_selector("#main-nav", state="hidden")
        until(page, "document.querySelector('.community').getBoundingClientRect().top < innerHeight")
        assert page.locator(".community").count() == 3
        until(page, "Array.from(document.querySelectorAll('.platform img')).every(e => e.naturalWidth > 0)")
        assert page.locator(".community").evaluate_all("els => els.map(e=>e.href)") == [
            "https://colibri.social/invite/did:plc:gdjlg5fso2zk6vuatag2gnya/fCUsVPaezw",
            "https://rootapp.gg/ACusxB87jgqlvsj9KmOs2Q",
            "https://steamcommunity.com/groups/LightCircle"]
        for lang in ("es-419", "de", "ja", "en"):
            page.select_option(".lang-switch", lang)
            assert "com." not in page.inner_text("#communities")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.set_viewport_size({"width":1440, "height":900})
        tile = page.locator(".community").first
        # Let the viewport settle. Pointer tilt intentionally resets on scroll and resize.
        tile.evaluate("el=>el.scrollIntoView({block:'center',behavior:'instant'})")
        page.evaluate("()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))")
        tile.hover(position={"x":42, "y":45})
        page.mouse.move(*tile.evaluate("el=>{const b=el.getBoundingClientRect();return [b.x+65,b.y+60]}"), steps=4)
        until(page, "!!document.querySelector('.community.tilting')")
        page.mouse.move(0, 0)
        until(page, "!document.querySelector('.community.tilting')")
        print(f"{theme}: defaults, saved theme, motion, blur and width checks passed", flush=True)
    assert not failures, failures


def main():
    with tempfile.TemporaryDirectory() as directory, sync_playwright() as pw:
        prepare(Path(directory))
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=directory))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        try:
            check(browser, f"http://127.0.0.1:{server.server_port}/")
        finally:
            browser.close()
            server.shutdown()
            server.server_close()


if __name__ == "__main__":
    main()
