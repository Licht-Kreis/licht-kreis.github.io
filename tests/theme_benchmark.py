"""Measure the same archive scroll on one or more local checkouts with Playwright."""
import argparse
import functools
import http.server
import json
import os
from pathlib import Path
import statistics
import threading

from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def measure(browser, client, base, root, theme, paused):
    # Track rendering processes too. Main-thread JS duration misses compositor work.
    def cpu():
        return sum(p["cpuTime"] for p in client.send("SystemInfo.getProcessInfo")["processInfo"])

    def route(r):
        if r.request.url.startswith(base):
            return r.continue_()
        if r.request.resource_type == "image":
            return r.fulfill(path=str(root / "branding/og-preview.jpg"))
        return r.abort()

    page = browser.new_page(viewport={"width": 1440, "height": 900}, locale="en-US")
    try:
        page.route("**/*", route)
        page.add_init_script(f"""localStorage.setItem('lk-theme', '{theme}');
            localStorage.setItem('lk-paused', '{int(paused)}');""")
        page.goto(base + "archive/")
        page.wait_for_selector(".card")
        page.evaluate("document.documentElement.style.scrollBehavior='auto'")
        page.wait_for_timeout(750)
        counts = page.evaluate("""() => ({
            cards:document.querySelectorAll('.card').length,
            blur:[...document.querySelectorAll('body *')].filter(el =>
                el.getBoundingClientRect().width && getComputedStyle(el).backdropFilter.includes('blur(')).length,
            ambient:Number(document.querySelector('.ambient').dataset.running === 'true' ||
              document.querySelector('.ambient').getAnimations({subtree:true}).some(a => a.playState === 'running'))
        })""")
        start = cpu()
        page.wait_for_timeout(1000)
        idle = cpu() - start
        start = cpu()
        intervals = page.evaluate("""async () => {
            const stamps = [], distance = Math.min(1580,document.documentElement.scrollHeight-innerHeight);
            for (let i=0; i<=60; i++) {
                stamps.push(await new Promise(requestAnimationFrame));
                scrollTo(0,Math.round(distance * Math.min(i,60-i)/30));
            }
            return stamps.slice(1).map((t,i)=>t-stamps[i]);
        }""")
        return {**counts, "idle_cpu_s":idle, "scroll_cpu_s":cpu()-start,
                "scroll_ms":sum(intervals), "p95_ms":sorted(intervals)[56]}
    finally:
        page.close()


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("sites", nargs="*", type=Path, default=[Path(".")])
    args.add_argument("--runs", type=int, default=3)
    args.add_argument("--software", action="store_true", help="Launch Chromium with --disable-gpu")
    opts = args.parse_args()
    if opts.runs < 1:
        args.error("Provide a positive run count")
    servers = {}
    try:
        for path in opts.sites:
            handler = functools.partial(Quiet, directory=str(path.resolve()))
            server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
            servers[path] = server
            threading.Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),
                                         args=["--disable-gpu"] if opts.software else [])
            client = browser.new_browser_cdp_session()
            for theme in ("fluent", "metro"):
                for paused in (True, False):
                    runs = {path: [] for path in servers}
                    for _ in range(opts.runs):
                        for path, server in servers.items():
                            base = f"http://127.0.0.1:{server.server_port}/"
                            runs[path].append(measure(browser, client, base, path, theme, paused))
                    for path, samples in runs.items():
                        medians = {key:round(statistics.median(x[key] for x in samples), 3)
                                   for key in samples[0]}
                        print(json.dumps(dict(site=str(path), theme=theme, paused=paused, **medians)), flush=True)
            browser.close()
    finally:
        for server in servers.values():
            server.shutdown()
            server.server_close()


if __name__ == "__main__":
    main()
