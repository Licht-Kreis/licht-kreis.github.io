"""Deterministic refresh-rate simulation plus real input on the staged pages."""
import functools
import http.server
import os
from pathlib import Path
import tempfile
import threading

from playwright.sync_api import sync_playwright
from planner_browser import Quiet, prepare
from browser_wait import until


def timing(browser):
    # Only this isolated page has a synthetic clock. Run the actual renderer,
    # sampling its ribbon vertices without requiring a high-refresh display.
    results = []
    for hz in (60, 120, 144, 240, 300):
        page = browser.new_page(viewport={"width": 920, "height": 640})
        page.set_content('<div class="ambient" style="width:900px;height:500px"></div>')
        page.evaluate("""() => {
            document.documentElement.dataset.theme = 'fluent';
            let clock = 0, id = 0, snapshot, shapes = [];
            const timers = new Map(), frames = new Map();
            performance.now = () => clock;
            window.requestAnimationFrame = fn => { frames.set(++id,fn); return id };
            window.cancelAnimationFrame = i => frames.delete(i);
            window.setTimeout = (fn,ms) => { timers.set(++id,[clock + ms,fn]); return id };
            window.clearTimeout = i => timers.delete(i);
            // Record geometry instead of rasterizing thousands of test frames.
            const ctx = {createLinearGradient:()=>({addColorStop(){}}), beginPath(){},
                stroke(){},closePath(){},fill(){},
                clearRect(){snapshot={at:clock,y:[]}; shapes.push(snapshot)},
                lineTo(x,y){if(snapshot.y.length<97) snapshot.y.push(y)}
            };
            HTMLCanvasElement.prototype.getContext = () => ctx;
            window.simulate = hz => {
                for(let i=0;i<=12*hz;i++){
                    const time = i*1000/hz;
                    for(const [k,[at,fn]] of timers) if(at<=time) {
                        timers.delete(k); clock=at; fn();
                    }
                    const ready=[...frames.values()]; frames.clear();
                    clock=time; ready.forEach(fn=>fn(time));
                }
                const recent = shapes.filter(s=>s.at>3000);
                return {flat:Math.max(...shapes[0].y)-Math.min(...shapes[0].y),
                        count:recent.length, last:recent.at(-1),
                        intervals:recent.slice(1).map((s,i)=>s.at-recent[i].at)};
            };
        }""")
        page.add_script_tag(path="ui/ambient.js")
        result = page.evaluate("hz=>simulate(hz)", hz)
        page.close()
        assert result["flat"] < .01
        assert 268 <= result["count"] <= 272, (hz, result["count"])
        assert max(result["intervals"]) < 42, (hz, max(result["intervals"]))
        assert result["last"]["at"] >= 11992
        shape = result["last"]["y"]
        assert max(shape) - min(shape) > 30
        results.append(shape)
        print(f"{hz} Hz · {result['count']} paints in 9 s · last frame {result['last']['at']:.2f} ms")
    for shape in results[1:]:
        assert max(abs(a-b) for a, b in zip(shape, results[0])) < .25


def check(browser, base):
    errors = []
    page = browser.new_page(viewport={"width": 1280, "height": 860}, has_touch=True)
    page.set_default_timeout(6500)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
    page.add_init_script("""{
        const original = CanvasRenderingContext2D.prototype.createRadialGradient;
        const animate = Element.prototype.animate;
        window.metroIntros = 0;
        Element.prototype.animate = function(...args) {
            if (this.matches('.ambient canvas')) window.metroIntros++;
            return animate.apply(this,args);
        };
        window.halos = 0;
        CanvasRenderingContext2D.prototype.createRadialGradient = function(...args) {
            if (this.canvas.closest('.ambient')) window.halos++;
            return original.apply(this,args);
        }
    }""")
    for mode in ("metro", "fluent"):
        for path in ("", "archive/", "archive/banners/"):
            page.goto(base + path)
            page.evaluate("theme=>localStorage.setItem('lk-theme',theme)", mode)
            page.reload()
            page.wait_for_selector(".ambient[data-running=true]", state="attached")
            assert page.get_attribute("html", "data-theme") == mode
            assert page.evaluate("document.elementFromPoint(14,220).matches('html, body, main, section')")
            page.mouse.move(14,220)
            if mode == "metro":
                until(page, "!!document.querySelector('.tile-light')")
            else:
                until(page, "window.halos > 0")
            page.mouse.down()
            page.mouse.move(14,340)
            page.mouse.up()
            assert not page.locator(".tile-pulse,.silk-pulse").count()
            page.locator(".appearance-trigger").click()
            assert not page.locator(".tile-light,.tile-pulse,.silk-pulse").count()
            page.keyboard.press("Escape")
            pulse = ".tile-pulse" if mode == "metro" else ".silk-pulse"
            page.mouse.click(14,220)
            page.wait_for_selector(pulse, state="attached")
            if mode == "metro":
                assert 0 < page.locator(".ambient i").count() <= 24
            page.wait_for_selector(pulse, state="detached")
            page.touchscreen.tap(15,240)
            page.wait_for_selector(pulse, state="attached")
            page.emulate_media(reduced_motion="reduce")
            until(page, "document.querySelector('.ambient').dataset.running==='false'")
            page.mouse.click(15,240)
            assert not page.locator(".ambient span,.ambient i").count()
            page.emulate_media(reduced_motion="no-preference")
            until(page, "document.querySelector('.ambient').dataset.running==='true'")
            assert page.evaluate("document.querySelector('.ambient canvas').getAnimations().length") == 0
            assert page.evaluate("window.metroIntros") == int(mode == "metro")
            print(mode, path or "home", "hover, click, drag, controls, tap and reduced motion OK")
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
        prepare(Path(folder))
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=folder))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        try:
            timing(browser)
            check(browser, f"http://127.0.0.1:{server.server_port}/")
        finally:
            browser.close()
            server.shutdown()
            server.server_close()
