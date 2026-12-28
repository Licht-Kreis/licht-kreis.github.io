"""Run from the repository root with Playwright and Chromium installed."""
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


def check(page, base):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
    page.set_default_timeout(4500)
    page.clock.set_fixed_time("2026-12-27T18:00:00Z")
    page.goto(base)
    page.click(".archive-links a[href$='#calendar']")
    page.wait_for_selector("#planner[open] .plan-toolbar")
    page.click("#plan-close")
    page.wait_for_selector("#planner", state="hidden")
    page.goto(base + "archive/#codes")
    page.wait_for_selector("#planner[open] .plan-toolbar")
    assert page.inner_text("#plan-heading") == "Redeem codes"
    page.keyboard.press("Escape")
    page.wait_for_selector("#planner", state="hidden")
    page.evaluate("""() => {
        const orig = LK_I18N.t;
        LK_I18N.t = (k,v) => k.startsWith('hlth.') ? k : orig(k,v);
    }""")
    page.click("#health")
    text = page.inner_text("#health-content")
    assert all(word in text for word in ["RSS providers", "denied (403)", "Cooldown ended", "xitter.cf"]), text
    assert "hlth." not in text
    page.keyboard.press("Escape")
    page.click("#banners")
    page.wait_for_selector(".board.now")
    page.locator(".cover").first.click()
    page.wait_for_selector("#art-view[open]")
    page.keyboard.press("Escape")
    page.locator(".pin").first.click()
    page.select_option("#zone", "Asia/Tokyo")
    page.click("[data-mode=watch]")
    page.reload()
    page.wait_for_selector(".board")
    assert page.input_value("#zone") == "Asia/Tokyo"
    assert page.locator(".board").count() == 1
    page.click(".pin")
    page.wait_for_selector(".board-empty")
    page.click("[data-mode=history]")
    page.wait_for_selector(".board.past")
    page.click("[data-mode=schedule]")
    page.select_option("#game", "Miresi")
    page.click(".board-empty button")
    page.wait_for_selector(".board.next")
    for lang in ("es-419", "ja", "de", "en"):
        page.select_option(".lang-switch", lang)
        assert not re.search(r"\b(?:bn|hlth|plan|arch)\.", page.inner_text("body"))
        for theme in ("classic", "fluent", "metro"):
            page.evaluate("theme => document.documentElement.dataset.theme = theme", theme)
            for w in (320, 375, 768, 1152, 1600):
                page.set_viewport_size(dict(width=w, height=860))
                assert page.evaluate("""() => [document.documentElement, ...document.querySelectorAll(
                    '.board, .board-controls, .group-title, .board .info'
                )].every(el => el.scrollWidth <= el.clientWidth+1)"""), (lang, theme, w)
    page.clock.set_fixed_time("2027-02-01T18:00:00Z")
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    page.wait_for_selector(".board-empty")
    assert not errors, errors
    print("Banner interactions, clock rollover, legacy translation fallback, deep links and 60 layouts OK")


def main():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root = Path(tmp)
        prepare(root)
        feeds = root / "archive/feeds.json"
        data = json.loads(feeds.read_text(encoding="utf8"))
        data.update(provider_cooldowns={"https://nitter.netbub.com/": 1700000000}, rss_health={
            "NTE": dict(status="ok", provider="https://xitter.cf/", providers={
                "nitter.netbub.com": dict(status="error", error="HTTP 403 Forbidden")
            })})
        feeds.write_text(json.dumps(data), encoding="utf8")
        schedule = root / "archive/banners/schedule.json"
        sample = dict(name="Luna", title="Moon", game="NTE", version="1.0", phase="1", certainty="confirmed",
                      url="https://gachafans.com/nte/banners", poster="../../branding/licht-kreis-mark.svg")
        records = [dict(sample, id=str(i), start=a + "T00:00:00Z", end=b + "T00:00:00Z")
                   for i, (a, b) in enumerate([("2026-12-01", "2026-12-20"), ("2026-12-20", "2027-01-01"),
                                               ("2027-01-01", "2027-01-15")])]
        schedule.write_text(json.dumps(dict(banners=records, sources={})), encoding="utf8")
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=tmp))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        try:
            page = browser.new_page(locale="en-US", reduced_motion="reduce", timezone_id="America/Mexico_City")
            check(page, f"http://127.0.0.1:{server.server_port}/")
        finally:
            browser.close()
            server.shutdown()
            server.server_close()


if __name__ == "__main__":
    main()
