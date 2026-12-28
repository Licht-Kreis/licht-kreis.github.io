"""Optional Playwright coverage using only the staged website and deterministic data."""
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


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(page, base, root):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
    page.set_default_timeout(4500)
    page.clock.set_fixed_time("2026-12-27T18:00:00Z")
    page.goto(base + "archive/")
    page.click("#calendar")
    page.wait_for_selector(".plan-event")
    assert page.locator("#plan-game option").count() == 8
    assert "Dec 30" in page.locator(".plan-when").first.inner_text()
    page.click(".plan-nav button:last-child")
    page.click("[data-day='2027-01-02']")
    assert page.locator(".plan-event").count() == 1
    page.keyboard.press("ArrowLeft")
    assert page.locator("[aria-pressed=true][data-day]").get_attribute("data-day") == "2027-01-01"
    with page.expect_download() as download:
        page.click(".plan-event button")
    text = download.value.path().read_text(encoding="utf8")
    assert "DTSTART;VALUE=DATE:20270101" in text and "DTEND;VALUE=DATE:20270104" in text
    page.select_option("#plan-game", "Miresi")
    page.wait_for_selector(".plan-empty")
    page.select_option("#plan-game", "NTE")
    page.click("#plan-codes")
    assert page.locator(".plan-code code").inner_text() == "MiXeD12"
    page.click(".plan-actions button:first-child")
    assert page.evaluate("navigator.clipboard.readText()") == "MiXeD12"
    page.click(".plan-actions button:last-child")
    page.wait_for_selector(".plan-empty")
    page.reload()
    page.click("#codes")
    page.click(".plan-filters button:nth-child(3)")
    assert page.locator("code").inner_text() == "MiXeD12"
    page.click(".plan-actions button:last-child")
    page.click(".plan-filters button:nth-child(2)")
    assert page.locator("code").inner_text() == "STALE1"
    page.click(".plan-filters button:nth-child(4)")
    assert page.locator("code").inner_text() == "EXPIRED1"
    page.fill(".plan-search input", "nothing")
    page.wait_for_selector(".plan-empty")
    page.locator("#plan-close").focus()
    page.keyboard.press("Escape")
    page.wait_for_selector("#planner", state="hidden")
    for lang in ("es-419", "ja", "de", "en"):
        page.select_option(".lang-switch", lang)
        for theme in ("classic", "fluent", "metro"):
            page.evaluate("theme => document.documentElement.dataset.theme = theme", theme)
            page.click("#calendar")
            page.wait_for_selector(".plan-event")
            for tab in ("events", "codes"):
                page.click("#plan-" + tab)
                assert "plan." not in page.locator("#planner").inner_text()
                for width in (320, 390, 768, 1024, 1440):
                    page.set_viewport_size({"width": width, "height": 835})
                    assert page.evaluate("""['planner','plan-inside','plan-body'].every(id=>{
                        const e=document.getElementById(id);return e.scrollWidth <= e.clientWidth+1
                    })"""), (tab, lang, theme, width)
            page.click("#plan-close")
    file = root / "archive/planner.json"
    valid = file.read_bytes()
    file.write_text("{}", encoding="utf8")
    page.click("#calendar")
    page.wait_for_selector("#plan-feedback button")
    file.write_bytes(valid)
    page.click("#plan-feedback button")
    page.wait_for_selector(".plan-event")
    page.click("#plan-close")
    page.click("#health")
    page.wait_for_selector("#health-content")
    assert "cooldown until" not in page.inner_text("#health-content")
    assert page.locator("#health-content").evaluate("e => e.scrollWidth <= e.clientWidth")
    page.click("#health-close")
    # Simulate the pre-planner dictionary from the deployed site.
    page.evaluate("""() => {
      const original = LK_I18N.t;
      LK_I18N.t = (key, vars) => key.startsWith('plan.') ? key : original(key, vars);
    }""")
    page.click("#calendar")
    page.wait_for_selector(".plan-event")
    assert page.inner_text("#plan-heading") == "Event calendar"
    page.click("#plan-codes")
    assert page.inner_text("#plan-heading") == "Redeem codes"
    assert "plan." not in page.inner_text("#planner")
    assert not errors, errors
    print("Planner interactions, calendar download, clipboard, persistence, retry and 120 layout checks OK")


def main():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root = Path(tmp)
        prepare(root)
        template = {"game": "NTE", "url": "https://example.org/post", "title": "Event"}
        events = [dict(template, start="2026-12-31T04:00:00+08:00", end="2026-12-31T06:00:00+08:00"),
                  dict(template, start="2027-01-01", end="2027-01-03")]
        code = dict(template, status="active", checked="2026-12-27")
        codes = [dict(code, code="MiXeD12"), dict(code, code="STALE1", checked="2026-12-21"),
                 dict(code, code="EXPIRED1", expires="2026-12-26")]
        (root / "archive/planner.json").write_text(json.dumps(
            dict(events=events, codes=codes, providers={})), encoding="utf8")
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=tmp))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        try:
            page = browser.new_page(locale="en-US", reduced_motion="reduce", timezone_id="America/Mexico_City",
                                    permissions=["clipboard-write", "clipboard-read"])
            check(page, f"http://127.0.0.1:{server.server_port}/", root)
        finally:
            browser.close()
            server.shutdown()
            server.server_close()


if __name__ == "__main__":
    main()
