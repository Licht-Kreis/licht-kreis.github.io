"""Run from repository root. Test server clocks and internal links without a network."""
import functools
import http.server
import json
import os
from pathlib import Path
import re
import tempfile
import threading

from playwright.sync_api import sync_playwright
from planner_browser import Quiet, prepare
from browser_wait import until
from scripts.banner_scope import CLOCKS, windows


def sample(root):
    row = dict(game="SilverPalace", name="Cinderella", id="hero", title="Glass Slipper",
               start="2026-12-14", end="2027-01-04T03:59:59Z", certainty="approx",
               url="https://gachafans.com/silver-palace/banners")
    row["windows"] = windows(row, "From server launch until 2027/01/04 11:59:59 (server time)")
    # Simulate an older post without a deployment index.
    post = json.loads((root / "archive/feeds.json").read_text(encoding="utf8"))["posts"][0]
    post.update(tweet_id="90000000000000000001", text="A cold announcement", title="A cold announcement")
    row.update(archiveId=post["tweet_id"], archiveMonth="2026-11")
    path = root / "archive/history/2026-11.json"
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(dict(posts=[post])), encoding="utf8")
    path = root / "archive/banners/schedule.json"
    path.write_text(json.dumps(dict(sources={}, banners=[row], servers=CLOCKS)), encoding="utf8")


def check(page, base, root):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(5000)
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) and
               "post-index.json" not in r.request.url else r.abort())
    page.clock.set_fixed_time("2026-12-28T19:00:00Z")
    boards = base + "archive/banners/"
    sample(root)
    page.goto(boards + "?type=resets")
    page.wait_for_selector(".reset-panel")
    assert page.locator(".reset-panel").count() == 2
    assert page.locator(".reset-block").count() == 6
    assert page.locator(".pending-games .game-line").count() == 5
    usa = page.locator("[data-game=NTE] .reset-block").first
    dates = lambda: usa.locator("time").evaluate_all("els=>els.map(el=>el.dateTime)")
    expected = ["2026-12-29T10:00:00.000Z", "2027-01-04T10:00:00.000Z"]
    assert dates() == expected
    page.select_option("#zone", "Asia/Tokyo")
    assert dates() == expected
    for lang in ("es-419", "ja", "de", "en"):
        page.select_option(".lang-switch", lang)
        assert not re.search(r"\b(?:bn|hlth|plan|arch)\.", page.inner_text("body"))
        for theme in ("classic", "fluent", "metro"):
            page.evaluate("theme => document.documentElement.dataset.theme = theme", theme)
            for w in (320, 375, 768, 1152, 1600):
                page.set_viewport_size(dict(width=w, height=900))
                assert page.evaluate("""() => [document.documentElement,...document.querySelectorAll(
                    '.reset-panel,.reset-time,.board-controls,#kinds, .pending-games'
                )].every(el => el.scrollWidth <= el.clientWidth + 1)"""), (lang, theme, w)
    page.select_option("#server", "sea")
    assert page.locator(".reset-block").count() == 1
    page.select_option("#game", "SilverPalace")
    assert page.input_value("#server") == "All"
    page.clock.set_fixed_time("2027-01-04T06:00:00Z")
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    page.click("[data-kind=character]")
    page.wait_for_selector(".board.now")
    assert page.inner_text(".scope-now") == "Europe"
    page.click(".region-note summary")
    assert "Asia" in page.inner_text(".region-note")
    page.select_option("#server", "asia")
    page.wait_for_selector(".board-empty")
    page.click("[data-mode=history]")
    page.wait_for_selector(".board.past")
    page.select_option("#server", "europe")
    page.click("[data-mode=schedule]")
    page.wait_for_selector(".board.now")
    assert page.inner_text(".timing strong") == "04:59:59"
    page.select_option("#zone", "America/Mexico_City")
    assert page.inner_text(".timing strong") == "04:59:59"
    page.locator(".board").hover(position={"x":35, "y":35})
    until(page, "!!document.querySelector('.board.tilting')")
    page.emulate_media(reduced_motion="reduce")
    until(page, "!document.querySelector('.board.tilting')")
    page.clock.set_fixed_time("2027-01-04T10:59:59Z")
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    page.wait_for_selector(".board-empty")
    page.click("[data-mode=history]")
    page.click(".in-app")
    page.wait_for_selector("#detail[open]")
    assert "A cold announcement" in page.inner_text("#detail")
    assert "month=2026-11" in page.url
    page.keyboard.press("Escape")
    until(page, "!location.search.includes('month=')")
    assert not errors, errors
    print("Regional deadlines, reset clocks, display zones, tilt, reduced motion and 60 layouts OK")


def run(test=check):
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root = Path(tmp)
        prepare(root)
        server = http.server.ThreadingHTTPServer(("127.0.0.1",0), functools.partial(Quiet,directory=tmp))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        try:
            page = browser.new_page(locale="en-US", timezone_id="America/Mexico_City")
            test(page, f"http://127.0.0.1:{server.server_port}/", root)
        finally:
            browser.close()
            server.shutdown()
            server.server_close()


if __name__ == "__main__":
    run()
