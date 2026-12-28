"""Verify theme defaults, rendering cost and accessibility on the staged site."""
import functools
import http.server
import os
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright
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
    routes = [("", ".shortcut"), ("archive/", ".card"), ("archive/banners/", "#results[aria-busy=false]")]
    for path, selector in routes:
        page.goto(base + path)
        page.wait_for_selector(selector)
        assert page.get_attribute("html", "data-theme") == "metro"
        assert page.input_value("input[name=theme]:checked") == "metro"
        assert page.evaluate("localStorage.getItem('lk-theme')") is None
    page.evaluate("localStorage.setItem('lk-theme','invalid')")
    page.reload()
    assert page.get_attribute("html", "data-theme") == "metro"

    for theme in ("fluent", "classic", "metro"):
        page.click(".appearance-trigger")
        page.click(f"#appearance [value={theme}] + span")
        page.keyboard.press("Escape")
        for path, selector in routes:
            page.goto(base + path)
            page.wait_for_selector(selector)
            assert page.get_attribute("html", "data-theme") == theme
            assert page.evaluate("""() => ![...document.querySelectorAll('body *')].some(
                n => getComputedStyle(n).backdropFilter?.includes('blur('))""")
            page.wait_for_function("""document.querySelector('.ambient')
                .getAnimations({subtree:true}).length === 1""")
            if path == "archive/":
                page.click("#health")
                page.wait_for_function("""document.querySelector('.ambient')
                    .getAnimations({subtree:true})[0]?.playState === 'paused'""")
                page.keyboard.press("Escape")
                page.wait_for_selector("#health-dialog", state="hidden")
            page.click(".appearance-trigger")
            page.click("#appearance .pause-motion")
            page.keyboard.press("Escape")
            page.reload()
            page.wait_for_selector(selector)
            assert page.get_attribute("html", "data-still") == "true"
            assert page.evaluate("document.getAnimations().length") == 0
            for width in (320, 390, 768, 1440):
                page.set_viewport_size({"width": width, "height": 900})
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (path, theme, width)
            page.click(".appearance-trigger")
            page.click("#appearance .pause-motion")
            page.keyboard.press("Escape")
            page.wait_for_function("""document.querySelector('.ambient')
                .getAnimations({subtree:true}).length === 1""")
            if path == "":
                page.mouse.move(1, 1)
                page.wait_for_function("""[...document.querySelectorAll('.tile-face')]
                    .some(el => el.getAnimations().length > 0)""")
            page.emulate_media(reduced_motion="reduce")
            page.wait_for_function("document.documentElement.dataset.still === 'true'")
            page.wait_for_function("document.getAnimations().length === 0")
            page.emulate_media(reduced_motion="no-preference")
            page.wait_for_function("document.documentElement.dataset.still === 'false'")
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
