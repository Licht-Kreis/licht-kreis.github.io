"""Local browser checks for archive visits, history, gestures and motion."""
import functools
import http.server
import json
import os
from pathlib import Path
import tempfile
import threading

from playwright.sync_api import sync_playwright
from browser_wait import until
from planner_browser import Quiet, prepare


def check(browser, base, root):
    archive = root/'archive'
    recent = archive/'feeds.json'
    index = archive/'inbox-index.json'
    history = archive/'history/2026-01.json'
    def item(name,channel='Ananta',date='2026-10-01T00:00:00Z'):
        return dict(id=name, channel=channel, text='Post '+name, date=date,
                    media=[dict(type='image', url='https://pbs.twimg.com/media/test.jpg')])
    def publish(version,hot,cold):
        recent.write_text(json.dumps(dict(updated=version,posts=hot,archive_months=[
            dict(path='history/2026-01.json',month='2026-01',count=len(cold))])))
        history.parent.mkdir(parents=True,exist_ok=True)
        history.write_text(json.dumps(dict(posts=cold)))
        rows=[[p[k] for k in ['id','channel','date','text']] for p in cold]
        index.write_text(json.dumps(dict(updated=version,history={'history/2026-01.json':rows})))
    cold = [item('history','NTE','2026-01-02T00:00:00Z')]
    hot = [item('old'),item('earlier','NTE')]
    publish('one',hot,cold)
    page=browser.new_page(viewport=dict(width=1280,height=860),locale='en-US')
    page.set_default_timeout(4600)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    requests=[]
    def route(r):
        if r.request.url.startswith(base):
            requests.append(r.request.url)
            return r.continue_()
        if r.request.resource_type == 'image':
            return r.fulfill(path='branding/og-preview.jpg')
        return r.abort()
    page.route('**/*',route)
    page.goto(base+'archive/')
    page.wait_for_selector('.card')
    assert not page.locator('.card.is-new').count()
    page.click('#inbox')
    page.wait_for_selector('.mail-row:has-text("history")')
    assert page.locator('.mail-row').count()==3
    assert not any('2026-01.json' in url for url in requests)
    page.locator('.mail-row:has-text("history") .mail-open').click()
    page.wait_for_selector('#detail[open]')
    assert 'Post history' in page.inner_text('#content')
    page.keyboard.press('Escape')
    page.wait_for_selector('#detail',state='hidden')
    assert page.locator('.mail-row').count()==2
    page.keyboard.press('Escape')
    page.wait_for_selector('#inbox-dialog',state='hidden')
    # Simulate a delayed post and a post that moved into an older month.
    cold.append(hot.pop())
    hot[:0]=[item('latest','NTE','2026-12-19T12:00:00Z'),item('late','Ananta','2026-02-18T06:00:00Z')]
    publish('two',hot,cold)
    page.reload()
    page.wait_for_selector('.is-new')
    assert page.locator('.is-new').count()==2
    assert page.locator('.is-new .read-state').first.inner_text().lower()=='new'
    page.click('#refresh')
    until(page,"!document.getElementById('refresh').disabled")
    assert page.locator('.is-new').count()==2
    page.click('#inbox')
    assert page.locator('.mail-row').count()==2
    until(page, "document.getElementById('inbox-unread').textContent.includes('4')")
    page.click('#inbox-feeds [data-feed=Ananta]')
    assert page.locator('.mail-row').count()==1
    page.click('#inbox-seen')
    assert not page.locator('.mail-row').count()
    page.click('#inbox-unread')
    assert page.locator('.mail-row').count()==2
    page.click('#inbox-feeds [data-feed=NTE]')
    page.click('#inbox-new')
    page.click('.mail-mark')
    assert not page.locator('.card.is-new').count()
    assert page.locator('.card.is-read').count()==1
    page.click('#inbox-close')
    page.wait_for_selector('#inbox-dialog',state='hidden')
    hot.insert(0,item('polled','NTE','2026-12-21T01:00:00Z'))
    publish('three',hot,cold)
    page.evaluate("checkForNewPosts()")
    until(page, "document.querySelector('#inbox').classList.contains('has-new')")
    page.click('#inbox')
    assert page.locator('.mail-row').count()==1
    assert 'Post polled' in page.inner_text('#inbox-list')
    for lang in ['es-419','ja','de','en']:
        page.locator('.lang-switch').evaluate("(el,v)=>{el.value=v;el.dispatchEvent(new Event('change'))}",lang)
        for w,h in [(320,650),(390,844),(768,910),(844,390),(1280,850)]:
            page.set_viewport_size(dict(width=w,height=h))
            assert page.evaluate("""() => {
                const d=document.querySelector('#inbox-dialog'), b=document.querySelector('#inbox-list');
                return d.scrollWidth<=d.clientWidth+1 && b.clientHeight>95 && b.scrollWidth<=b.clientWidth+1
            }"""), (lang,w)
    page.keyboard.press('Escape')
    page.wait_for_selector('#inbox-dialog',state='hidden')
    page.reload()
    page.wait_for_selector('.card')
    assert not page.locator('.card.is-new').count()
    page.click('#inbox')
    until(page,"document.querySelectorAll('.mail-row').length===4")
    page.keyboard.press('Escape')
    page.wait_for_selector('#inbox-dialog',state='hidden')
    card=page.locator('.card').first
    for theme in ['metro','fluent']:
        page.evaluate("v=>document.documentElement.dataset.theme=v",theme)
        page.mouse.move(5,5)
        card.scroll_into_view_if_needed()
        page.wait_for_timeout(150)
        card.hover(position={'x':35,'y':36})
        until(page,"document.querySelector('.card').classList.contains('tilting') && getComputedStyle(document.querySelector('.card')).transform.startsWith('matrix3d')")
        page.mouse.move(5,5)
        until(page,"!document.querySelector('.tilting')")
        card.locator('.tile-face img').first.click()
        page.wait_for_selector('#light-stage img')
        assert page.is_disabled('#media-reset')
        page.hover('#media-right')
        page.wait_for_timeout(200)
        assert page.locator('#media-right svg').evaluate("el=>getComputedStyle(el).transform!='none'")
        page.click('#media-right')
        assert not page.is_disabled('#media-reset')
        assert page.locator('#light-stage img').evaluate("el=>el.getAnimations().length>0")
        assert page.locator('#media-right svg').evaluate("el=>el.getAnimations().some(a=>a.id==='activate')")
        page.click('#media-reset')
        assert page.is_disabled('#media-reset')
        page.keyboard.press('Escape')
        page.wait_for_selector('#lightbox',state='hidden')
    # Pending updates must be usable in the inbox without tearing down a dialog.
    page.click('#inbox')
    hot.insert(0,item('pending','Ananta','2026-12-22T01:00:00Z'))
    publish('four',hot,cold)
    page.evaluate("checkForNewPosts()")
    page.click('#inbox-new')
    assert 'Post pending' in page.inner_text('#inbox-list')
    assert page.is_visible('#pending-feed')
    page.keyboard.press('Escape')
    page.wait_for_selector('#inbox-dialog',state='hidden')
    page.click('#pending-feed')
    page.wait_for_selector('.card.is-new')
    assert page.locator('.card.is-new').count()==1
    assert not page.is_visible('#pending-feed')
    # Missing history is explicit, and recovering it must not flag the whole archive.
    index.unlink()
    page.click('#refresh')
    page.click('#inbox')
    until(page,"document.querySelector('#inbox-since').textContent.includes('Recent posts only')")
    page.keyboard.press('Escape')
    page.wait_for_selector('#inbox-dialog',state='hidden')
    publish('five',hot,cold)
    page.click('#refresh')
    page.click('#inbox')
    until(page,"document.querySelector('#inbox-since').textContent.includes('Full archive')")
    assert page.locator('.mail-row').count()==1
    page.keyboard.press('Escape')
    page.wait_for_selector('#inbox-dialog',state='hidden')
    page.emulate_media(reduced_motion='reduce')
    card.hover()
    page.wait_for_timeout(100)
    assert not page.locator('.tilting').count()
    card.locator('.tile-face img').first.click()
    page.click('#media-left')
    assert not page.locator('#light-stage img').evaluate('el=>el.getAnimations().length')
    assert not errors,errors
    print('Visit baseline, cold history, late arrivals, poll, read state, 20 layouts, 3D, zoom and motion OK')


def main():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root=Path(tmp)
        prepare(root)
        server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=tmp))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
        try:
            check(browser,f'http://127.0.0.1:{server.server_port}/',root)
        finally:
            browser.close()
            server.shutdown()
            server.server_close()


if __name__=='__main__':
    main()
