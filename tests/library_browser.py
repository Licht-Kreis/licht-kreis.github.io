"""Offline library browser regression tests. The data and artwork are synthetic."""
import functools
import http.server
import json
import os
import threading
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from planner_browser import Quiet, prepare
from browser_wait import until


def record(i, kind="ANIME", **extra):
    entry = {
        "id": i + 200, "status": "COMPLETED" if i % 3 else "CURRENT",
        "score": 70 + i % 25, "progress": 9, "progressVolumes": 2,
        "repeat": 0, "updatedAt": 1798000000 + i, "private": False,
        "startedAt": {"year": 2026, "month": 2, "day": 1},
        "completedAt": {"year": 2026, "month": 4, "day": 7},
        "media": {"id": i, "type": kind, "isAdult": False,
                  "title": {"romaji": f"Test story {i:02d}", "english": f"English story {i:02d}", "native": "物語" + str(i)},
                  "coverImage": {"large": "https://s4.anilist.co/test.png"},
                  "bannerImage": "https://s4.anilist.co/banner.png",
                  "format": "TV" if kind == "ANIME" else "MANGA",
                  "seasonYear": 2025, "episodes": 12 if kind == "ANIME" else None,
                  "chapters": 30 if kind == "MANGA" else None, "volumes": 4,
                  "genres": ["Action", "Fantasy"] if i % 2 else ["Mystery"]}
    }
    entry.update(extra)
    return entry


def check(browser, base):
    page = browser.new_page(viewport={"width": 1440, "height": 1000}, locale="en-US", reduced_motion="reduce")
    errors, requests, leaked = [], [], []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("request", lambda req: leaked.append(req.url) if "evil.invalid" in req.url else None)
    anime = [record(i) for i in range(1, 47)]
    manga = [record(i, "MANGA") for i in range(100, 105)]
    private, adult = record(900, private=True), record(901)
    adult["media"]["isAdult"] = True
    suspicious = record(902)
    suspicious["media"]["title"]["romaji"] = '<svg onload="window.injected=1">'
    suspicious["media"]["coverImage"]["large"] = "https://evil.invalid/img.png"
    suspicious["media"]["bannerImage"] = "javascript:alert(1)"
    suspicious["media"]["genres"] = ["Mystery"]
    mode = ["ok"]
    def route(r):
        u = r.request.url
        if u.startswith(base):
            return r.continue_()
        if u == "https://graphql.anilist.co/":
            headers = {"Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"content-type,accept", "Access-Control-Allow-Methods":"POST,OPTIONS", "Access-Control-Expose-Headers":"Retry-After"}
            if r.request.method == "OPTIONS":
                return r.fulfill(status=204, headers=headers)
            payload = r.request.post_data_json
            assert "6906173" in payload["query"]
            assert "notes" not in payload["query"] and "mutation" not in payload["query"]
            assert "authorization" not in r.request.headers
            kind, chunk = payload["variables"]["type"], payload["variables"]["chunk"]
            requests.append((kind, chunk))
            if mode[0] == "rate":
                return r.fulfill(status=429, headers={**headers, "Retry-After":"1800"}, json={"errors":[{"status":429}]})
            if mode[0] == "denied":
                return r.fulfill(status=403, headers=headers, json={"errors":[{"status":403}]})
            rows = (anime[:35]+[private,adult] if chunk == 1 else anime[35:]+[anime[0],suspicious]) if kind=="ANIME" else manga
            return r.fulfill(status=200, headers=headers, json={"data":{"MediaListCollection":{
                "hasNextChunk":kind=="ANIME" and chunk==1, "lists":[{"entries":rows}]}}})
        if u.startswith("https://s4.anilist.co/"):
            return r.fulfill(status=200, content_type="image/svg+xml", body='<svg xmlns="http://www.w3.org/2000/svg" width="160" height="240"><rect width="160" height="240" fill="#264976"/><circle cx="80" cy="120" r="48" fill="#6192b5"/></svg>')
        return r.abort()
    page.route("**/*", route)
    page.set_default_timeout(7000)
    page.clock.install()
    page.goto(base)
    assert not requests
    page.locator(".library-shortcut").click()
    page.wait_for_selector('#library-sync[data-state=ready]')
    assert requests == [('ANIME',1),('ANIME',2),('MANGA',1)], requests
    assert page.locator('[data-count]').all_inner_texts() == ['47','5']
    assert page.locator('.library-card').count() == 24
    assert page.locator('.library-card[data-entry="902"]').count() == 1
    assert page.locator('.library-card[data-entry="900"],.library-card[data-entry="901"]').count() == 0
    assert not page.evaluate("window.injected") and not leaked
    page.locator('#library-more').scroll_into_view_if_needed()
    until(page,"document.querySelectorAll('.library-card').length === 47")
    page.locator('#library-search').fill('English story 05')
    until(page,"document.querySelectorAll('.library-card').length === 1")
    page.locator('.library-card').click()
    page.wait_for_selector('#library-detail[open]')
    assert page.locator('#detail-title').inner_text()=="Test story 05"
    assert page.locator('#library-detail-content a').get_attribute('href') == 'https://anilist.co/anime/5/'
    page.keyboard.press('Escape')
    page.wait_for_selector('#library-detail',state='hidden')
    assert page.evaluate("document.activeElement.dataset.entry") == '5'
    page.locator('#library-search').fill('')
    page.select_option('#library-sort','score')
    assert '★ 94' in page.locator('.library-card').first.inner_text()
    page.select_option('#library-sort','title')
    assert page.locator('.library-card-title').first.inner_text().startswith('<svg')
    page.select_option('#library-sort','recent')
    page.select_option('#library-genre','Mystery')
    assert "23" in page.locator('#library-result').inner_text() or "24" in page.locator('#library-result').inner_text()
    page.select_option('#library-genre','')
    page.locator('[data-status=COMPLETED]').click()
    assert all("Completed" in name for name in page.locator('.library-card').evaluate_all('els=>els.map(e=>e.getAttribute("aria-label"))'))
    page.locator('[data-type=MANGA]').click()
    assert page.locator('.library-card').count()==5
    assert page.locator('[data-status=CURRENT]').inner_text().startswith('Reading')
    page.select_option('#library-title-language','english')
    assert page.locator('.library-card-title').first.inner_text().startswith('English story')
    page.locator('[data-view=list]').click()
    assert page.locator('#library-grid').get_attribute('data-view')=='list'
    assert page.locator('#library-grid').get_attribute('aria-pressed') is None
    for theme in ('metro','fluent'):
        page.click('.appearance-trigger')
        page.click(f'[value={theme}] + span')
        page.keyboard.press('Escape')
        assert page.locator('html').get_attribute('data-theme')==theme
        for lang in ('en','es-419','de','ja'):
            page.select_option('.lang-switch',lang)
            assert 'lib.' not in page.locator('#library-main').inner_text()
            for width in (320,390,768,1024,1440):
                page.set_viewport_size({'width':width,'height':900})
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(theme,lang,width)
        print(theme,'all layouts and languages OK')
    page.select_option('.lang-switch','en')
    page.set_viewport_size({'width':1440,'height':900})
    page.emulate_media(reduced_motion='no-preference')
    until(page,"document.querySelector('.ambient').dataset.running==='true'")
    page.evaluate("scrollTo({top:0,behavior:'instant'})")
    page.mouse.move(4,4)
    page.wait_for_timeout(100)
    page.clock.fast_forward(3500)
    # Theme preferences and the shared live-tile scheduler apply to this page.
    until(page,"document.querySelector('.library-feature .feature-alternate').hidden===false || document.querySelector('.library-feature .tile-face').getAnimations().length>0")
    card=page.locator('.library-card').first
    card.hover()
    page.mouse.move(*card.evaluate("el=>{const b=el.getBoundingClientRect();return [b.x+35,b.y+35]}"))
    until(page,"!!document.querySelector('.library-card.tilting')")
    card.click()
    page.wait_for_selector('#library-detail[open]')
    until(page,"document.querySelector('.ambient').dataset.running==='false'")
    page.keyboard.press('Escape')
    page.wait_for_selector('#library-detail',state='hidden')
    page.emulate_media(reduced_motion='reduce')
    mode[0]='rate'
    page.clock.fast_forward(61_000)
    page.click('#library-refresh')
    page.wait_for_selector('#library-sync[data-state=error]')
    assert page.locator('.library-card').count()==5
    assert "Last successful sync" in page.locator('#sync-text').inner_text()
    assert page.locator('#library-refresh').is_disabled()
    n=len(requests)
    page.clock.fast_forward(16*60_000)
    assert len(requests)==n
    mode[0]='denied'
    page.clock.fast_forward(15*60_000)
    page.wait_for_selector('#library-sync[data-state=error]')
    until(page,"document.querySelectorAll('.library-card').length===0")
    n=len(requests)
    page.clock.fast_forward(20*60_000)
    assert len(requests)==n
    assert 'unavailable' in page.locator('#sync-text').inner_text()
    assert not leaked and not errors,(leaked,errors)
    assert page.evaluate("Object.keys(localStorage).every(k=>!k.includes('snapshot'))")
    print('Collection pagination, privacy, XSS-safe rendering, sorting controls, detail, rate limit and access errors OK')
    page.close()


if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        prepare(Path(tmp))
        server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=tmp))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
        try:
            check(browser,f'http://127.0.0.1:{server.server_port}/')
        finally:
            browser.close();server.shutdown();server.server_close()
