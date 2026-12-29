"""Offline inline playback checks with a FFmpeg-generated movie (no external video)."""
import functools
import http.server
import json
import os
from pathlib import Path
import tempfile
import threading
from playwright.sync_api import sync_playwright
from planner_browser import Quiet, prepare
from browser_wait import until


def exercise(browser, base, clip):
    ext = clip.suffix
    page = browser.new_page(viewport={"width": 1440, "height": 960}, locale="en-US")
    page.set_default_timeout(6000)
    failures, requests = [], []
    page.on("pageerror", lambda e: failures.append(str(e)))
    page.on("console", lambda m: failures.append(m.text) if "Content Security Policy" in m.text else None)

    def route(r):
        url = r.request.url
        if url.startswith(base):
            return r.continue_()
        if "untrusted.invalid" in url:
            failures.append(url)
        if url.startswith("https://video.twimg.com/"):
            requests.append(url)
            assert not r.request.headers.get("referer")
            if "error" in url:
                return r.fulfill(status=403)
            return r.fulfill(path=clip, headers={"Access-Control-Allow-Origin":"*"}, content_type="video/" + ext[1:])
        if r.request.resource_type == "image":
            return r.fulfill(path="branding/og-preview.jpg")
        return r.abort()

    page.route("**/*", route)
    page.goto(base + "archive/")
    page.wait_for_selector(".card")
    cards = page.locator(".card")
    a, b = cards.nth(0), cards.nth(1)
    assert a.locator(".media-summary").inner_text() == "1 image · 2 videos"
    assert b.locator(".media-summary").inner_text() == "1 video"
    assert cards.nth(2).locator(".media-summary").inner_text() == "1 video still"
    assert not cards.nth(2).locator(".inline-play").is_visible()
    assert cards.nth(3).locator(".inline-media").count() == 0
    assert not requests and page.locator("#autoplay").get_attribute("aria-checked") == "false"
    page.context.grant_permissions(["clipboard-read","clipboard-write"])
    a.locator(".tile-face:visible img").click()
    page.click("#light-next")
    until(page, "document.querySelector('#light-stage video')?.videoWidth === 320")
    assert page.inner_text('#file-dim') == '320 × 180'
    assert page.get_attribute('#media-copy','title') == 'Copy video frame'
    page.click('#media-copy')
    until(page, "!document.querySelector('#media-copy').disabled")
    assert page.inner_text('#light-feedback') == 'Copied'
    assert page.evaluate("async()=> (await navigator.clipboard.read())[0].types.includes('image/png')")
    page.keyboard.press('Escape')
    page.wait_for_selector('#lightbox',state='hidden')
    a.locator(".inline-fit").click()
    a.locator(".inline-next").click()
    a.locator(".inline-next").press("ArrowLeft")
    assert a.locator("[data-position]").inner_text() == "1 / 3"
    a.locator(".inline-media").evaluate("""node => {
        function swipe(type, x) {
            const touch = new Touch({identifier:1, target:node, clientX:x, clientY:20});
            node.dispatchEvent(new TouchEvent(type, {touches:[touch], changedTouches:[touch]}));
        }
        swipe('touchstart',190);
        swipe('touchend',50);
    }""")
    assert a.locator("[data-position]").inner_text() == "2 / 3"
    a.locator(".inline-play").click()
    until(page, "document.querySelector('.card video')?.currentTime > 0")
    assert not page.locator("dialog[open]").count()
    assert a.locator("video").evaluate("v=>v.controls && v.playsInline && !v.muted")
    b.locator(".inline-play").click()
    until(page, "document.querySelector('.card video')?.currentTime > 0")
    assert not a.locator("video").count() and b.locator("video").count() == 1
    b.locator(".inline-stop").click()
    assert not page.locator(".card video").count()
    page.locator("#autoplay").click()
    page.reload()
    v = page.locator(".card video")
    until(page, "document.querySelector('.card video')?.currentTime > 0")
    assert v.count() == 1 and v.evaluate(f"v=>v.muted && v.src.endsWith('a{ext}')")
    assert not page.locator(".card.is-read").count()
    # Accelerate actual playback without seeking or simulating an ended event.
    v.evaluate("v=>v.playbackRate=8")
    until(page, f"document.querySelector('.card video')?.src.endsWith('b{ext}')")
    assert v.count() == 1 and v.evaluate("v=>v.muted")
    v.evaluate("v=>v.playbackRate=8")
    until(page, f"document.querySelector('.card video')?.src.endsWith('c{ext}')")
    assert v.count() == 1
    v.evaluate("v=>v.pause()")
    page.wait_for_timeout(250)
    assert v.evaluate("v=>v.paused && !v.closest('.sampling')")
    page.locator("#health").click()
    assert not v.count()
    page.keyboard.press('Escape')
    page.wait_for_selector("#health-dialog", state="hidden")
    page.emulate_media(reduced_motion="reduce")
    page.reload()
    page.wait_for_selector(".card")
    page.wait_for_timeout(850)
    assert not v.count()
    page.emulate_media(reduced_motion="no-preference")
    until(page, "document.querySelector('.card video')?.currentTime > 0")
    page.evaluate("scrollTo({top:document.body.scrollHeight, behavior:'instant'})")
    until(page, "document.querySelectorAll('.card video').length === 0")
    page.locator("#autoplay").click()
    cards.nth(4).locator(".inline-play").click()
    cards.nth(4).locator(".inline-error").wait_for()
    assert not v.count()
    for theme in ('metro', 'classic', 'fluent'):
        page.evaluate("theme => document.documentElement.dataset.theme=theme", theme)
        for width in [320,390,768,1440]:
            page.set_viewport_size({"width":width, "height":850})
            b.locator(".inline-play").click()
            until(page, "document.querySelector('.card video')?.currentTime > 0")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            b.locator(".inline-stop").click()
    b.locator(".inline-play").click()
    page.locator('[data-select-id=view] button').last.click()
    assert not v.count()
    b.locator(".inline-play").click()
    until(page, "document.querySelector('.card video')?.currentTime > 0")
    assert v.evaluate("v=>getComputedStyle(v).objectFit") == 'contain'
    for lang in ["es-419","de","ja","en"]:
        page.select_option(".lang-switch",lang)
        assert 'inline.' not in page.locator("body").inner_text()
    assert not failures, failures
    print("Manual playback, 15s rotation, teardown, CSP, 12 layouts, square view and translations OK")


def main():
    import subprocess
    with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
        root = Path(folder)
        prepare(root)
        mp4 = os.getenv("LK_TEST_MP4") == "1"
        clip = root / ("local.mp4" if mp4 else "local.webm")
        options = ["libx264","-movflags","+faststart"] if mp4 else ["libvpx","-deadline","realtime"]
        subprocess.run(["ffmpeg","-loglevel","error","-f","lavfi","-i","testsrc2=size=320x180:rate=8",
                        "-t","19","-c:v",*options,"-threads","2",str(clip)],check=True)
        poster = "https://pbs.twimg.com/media/test.jpg"
        def movie(name):
            return dict(type="video", url="https://video.twimg.com/"+name+clip.suffix, poster=poster)
        items = [[dict(type="image",url=poster),movie("a"),movie("b")], [movie("c")],
                 [dict(type="video-thumbnail", url=poster)],
                 [dict(type="image", url="https://untrusted.invalid/image.jpg")], [movie("error")]]
        posts = [dict(id=str(i), channel="Ananta", text="Test transmission", media=m)
                 for i,m in enumerate(items + [[] for _ in range(24)])]
        (root / 'archive/feeds.json').write_text(json.dumps(dict(posts=posts)))
        server = http.server.ThreadingHTTPServer(('127.0.0.1',0),
            functools.partial(Quiet,directory=folder))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        try:
            exercise(browser,f"http://127.0.0.1:{server.server_port}/",clip)
        finally:
            browser.close()
            server.shutdown()
            server.server_close()


if __name__ == '__main__':
    main()
