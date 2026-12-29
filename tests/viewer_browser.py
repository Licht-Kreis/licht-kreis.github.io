"""Playwright coverage for the staged, offline archive lightbox."""
import functools
import http.server
import json
import os
import tempfile
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright
from planner_browser import Quiet, prepare
from browser_wait import until


def check(browser, base):
    page = browser.new_page(viewport={"width":1280,"height":840},locale='en-US',has_touch=True)
    page.context.grant_permissions(["clipboard-read","clipboard-write"])
    page.set_default_timeout(4800)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console",lambda msg: errors.append(msg.text) if 'Content Security Policy' in msg.text else None)
    data = Path('branding/og-preview.jpg').read_bytes()
    def route(r):
        url = r.request.url
        if url.startswith(base):
            return r.continue_()
        if url.startswith('https://pbs.twimg.com/'):
            headers = {'Content-Length':str(len(data))}
            if 'no-cors' in url and r.request.resource_type == 'fetch':
                return r.abort()
            if 'no-cors' not in url:
                headers['Access-Control-Allow-Origin']='*'
            return r.fulfill(headers=headers,content_type='image/jpeg',body=data)
        return r.abort()
    page.route('**/*', route)
    page.goto(base+'archive/')
    card = page.locator('.card').first
    card.locator('.inline-fit').click()
    assert not page.locator('dialog[open]').count()
    card.locator('.inline-next').click()
    card.locator('.tile-face:visible img').click()
    page.wait_for_selector('#lightbox[open]')
    assert not page.locator('#detail[open]').count()
    assert page.inner_text('#light-count') == '2 / 3'
    assert page.inner_text('#file-name') == 'two.jpg'
    until(page, "document.querySelector('#file-size').title.endsWith(' B')")
    until(page, "document.querySelector('#file-dim').textContent.includes('×')")
    page.click('#media-link')
    assert page.evaluate("navigator.clipboard.readText()").endswith('two.jpg')
    page.click('#media-copy')
    until(page,"!document.querySelector('#media-copy').disabled")
    assert page.evaluate("async()=> (await navigator.clipboard.read())[0].types.includes('image/png')")
    with page.expect_download() as d:
        page.click('#media-download')
    assert d.value.suggested_filename=='two.jpg' and d.value.path().read_bytes()==data
    page.click('#media-heart')
    assert page.get_attribute('#media-heart','aria-pressed')=='true'
    page.click('#media-right')
    assert 'rotate(90deg)' in page.get_attribute('#light-stage img','style')
    page.click('#media-left')
    page.click('#media-plus')
    assert page.inner_text('#zoom-value')=='125%'
    page.click('#media-minus')
    assert page.inner_text('#zoom-value')=='100%'
    stage = page.locator('#light-stage')
    stage.hover()
    page.mouse.wheel(0,-180)
    until(page, "document.querySelector('#light-stage').classList.contains('magnified')")
    old = page.get_attribute('#light-stage img','style')
    page.mouse.down()
    page.mouse.move(540,370,steps=3)
    page.mouse.up()
    assert page.get_attribute('#light-stage img','style')!=old
    page.click('#media-reset')
    assert page.inner_text('#zoom-value')=='100%'
    def touch(kind, coords):
        stage.evaluate("""(el,[kind,coords])=>{
            const rect=el.getBoundingClientRect();
            for (const [id,x] of coords) el.dispatchEvent(new PointerEvent(kind,
              {pointerId:id, clientX:rect.left+x,clientY:rect.top+100,pointerType:'touch',bubbles:true}));
        }""",[kind,coords])
    stage.evaluate('el=>el.setPointerCapture=()=>{}')
    touch('pointerdown',[[1,200],[2,300]])
    touch('pointermove',[[1,150],[2,350]])
    touch('pointerup',[[1,150],[2,350]])
    assert page.inner_text('#zoom-value')=='200%'
    assert page.inner_text('#light-count')=='2 / 3'
    page.click('#zoom-value')
    touch('pointerdown',[[1,280]])
    touch('pointerup',[[1,120]])
    assert page.inner_text('#light-count')=='3 / 3'
    page.click('#media-copy')
    page.wait_for_selector('#light-feedback a')
    assert page.inner_text('#file-size')=='Size unavailable'
    page.keyboard.press('ArrowLeft')
    page.click('.light-toolbar > button[aria-pressed]')
    for width,height in [(320,680),(390,840),(768,900),(844,390),(1280,840)]:
        page.set_viewport_size(dict(width=width,height=height))
        assert page.evaluate("""() => {
          const el=document.querySelector('#lightbox');
          return el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1
           && document.querySelector('#light-stage').clientHeight>100
        }"""),width
    page.keyboard.press('Escape')
    page.wait_for_selector('#lightbox',state='hidden')
    page.reload()
    page.click('#favorites')
    assert page.inner_text('#file-name')=='two.jpg'
    page.click('#media-heart')
    page.wait_for_selector('#lightbox',state='hidden')
    assert page.evaluate("localStorage.getItem('lk-media-favorites')")=='[]'
    page.mouse.move(1,1)
    for theme in ['metro','fluent','classic']:
        page.evaluate("t=>document.documentElement.dataset.theme=t",theme)
        card.press('Enter')
        page.wait_for_selector('#detail[open]')
        if theme=='metro':
            assert page.locator('.post-cell').count()>3
            assert page.locator('.post-cell .attachment').count()>3
        if theme=='fluent':
            assert page.evaluate("document.querySelector('#detail').getAnimations().length>0")
        page.wait_for_timeout(620)
        assert not page.locator('.post-cell').count()
        page.keyboard.press('Escape')
        if theme=='metro':
            assert page.locator('.post-cell').count()>3
        page.wait_for_selector('#detail',state='hidden')
        assert not page.locator('.post-cell').count()
    page.emulate_media(reduced_motion='reduce')
    page.evaluate("document.documentElement.dataset.theme='metro'")
    card.press('Enter')
    assert not page.locator('.post-cell').count()
    page.keyboard.press('Escape')
    page.wait_for_selector('#detail',state='hidden')
    assert not errors, errors
    print("Direct entry, metadata, clipboard, download, favorites, gestures, layouts, motion and fallback OK")


def main():
    with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
        root = Path(folder)
        prepare(root)
        items=[dict(type="image",url="https://pbs.twimg.com/media/"+name+".jpg")
               for name in ('one','two','no-cors')]
        post=dict(channel="Ananta",id="test",text="Archive gallery test",media=items)
        (root/'archive/feeds.json').write_text(json.dumps(dict(posts=[post])))
        server=http.server.ThreadingHTTPServer(('127.0.0.1',0),
            functools.partial(Quiet,directory=folder))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
        try:
            check(browser,f'http://127.0.0.1:{server.server_port}/')
        finally:
            browser.close()
            server.shutdown()
            server.server_close()


if __name__=='__main__':
    main()
