/* Public personal library. No account tokens, storage of provider data, or mutations. */
(() => {
  'use strict';
  const API = 'https://graphql.anilist.co';
  const USER = 6906173;
  const INTERVAL = 15 * 60_000, MIN_REFRESH = 60_000, STEP = 24;
  const statuses = ['ALL','CURRENT','COMPLETED','PLANNING','PAUSED','REPEATING','DROPPED'];
  const types = ['ANIME','MANGA'];
  const hosts = new Set(['s4.anilist.co','s3.anilist.co','s.anilist.co']);
  const query = `query Library($type: MediaType!, $chunk: Int!) {
    MediaListCollection(userId: ${USER}, type: $type, chunk: $chunk, perChunk: 100, forceSingleCompletedList: true) {
      hasNextChunk
      lists {
        entries {
          id status score(format: POINT_100) progress progressVolumes repeat updatedAt private
          startedAt { year month day } completedAt { year month day }
          media {
            id type isAdult title { romaji english native }
            coverImage { large } bannerImage format status seasonYear startDate { year }
            episodes chapters volumes genres
          }
        }
      }
    }
  }`;
  const $ = id => document.getElementById(id);
  const tr = (key, vars = {}) => LK_I18N.t('lib.' + key, vars);
  const el = (tag, cls, content) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (content !== undefined) node.textContent = String(content);
    return node;
  };
  const num = n => new Intl.NumberFormat(LK_I18N.getLang(), { maximumFractionDigits:1 }).format(n);
  const dateTime = t => new Intl.DateTimeFormat(LK_I18N.getLang(), { dateStyle:'medium', timeStyle:'short' }).format(t);
  const int = v => Number.isSafeInteger(v) && v >= 0 ? v : 0;
  const str = v => typeof v === 'string' ? v.trim().slice(0,240) : '';
  const imageURL = value => {
    try {
      const u = new URL(value);
      if (u.protocol === 'https:' && hosts.has(u.hostname) && !u.port && !u.username && !u.password) return u.href;
    } catch {}
    return '';
  };
  const getPref = (key, allowed, fallback) => {
    try { const p = localStorage.getItem('lk-library-' + key); if (allowed.includes(p)) return p; } catch {}
    return fallback;
  };
  const savePref = (key, value) => { try { localStorage.setItem('lk-library-' + key,value); } catch {} };
  let type = 'ANIME', status = 'ALL', cap = STEP, library = null;
  let view = getPref('view',['gallery','list'],'gallery');
  let titleLanguage = getPref('titles',['romaji','english','native'],'romaji');
  let lastSuccess = 0, nextAllowed = 0, nextAutomatic = 0, busy = false, denied = false, failures = 0;
  let syncState = 'loading', syncKey = 'loading', selected = null, opener = null, closeAnimation = null;
  let requestsThisRefresh = 0;
  const grid = $('library-grid'), dialog = $('library-detail'), more = $('library-more');
  const cover = (entry, eager = false) => {
    const box = el('div','library-cover');
    const fallback = el('span','cover-fallback',title(entry).slice(0,1));
    fallback.setAttribute('aria-hidden','true');
    box.append(fallback);
    if (entry.cover) {
      const img = el('img');
      img.alt = '';
      img.decoding = 'async';
      img.loading = eager ? 'eager' : 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.onerror = () => img.remove();
      img.src = entry.cover;
      box.append(img);
    }
    return box;
  };
  const title = e => e.titles[titleLanguage] || e.titles.romaji || e.titles.english || e.titles.native || tr('untitled');
  const statusLabel = (state, kind = type) =>
    tr(state === 'CURRENT' && kind === 'MANGA' ? 'READING' : state === 'REPEATING' && kind === 'MANGA' ? 'REREADING' : state);
  const urlFor = entry => 'https://anilist.co/' + entry.type.toLowerCase() + '/' + entry.mediaId + '/';
  const format = entry => entry.format ? tr('format_' + entry.format) : '';
  const total = e => e.type === 'ANIME' ? e.episodes : e.chapters;
  const progressLabel = e => {
    const max = total(e);
    return (max ? num(e.progress) + ' / ' + num(max) : num(e.progress)) + ' ' + tr(e.type === 'ANIME' ? 'episodes' : 'chapters');
  };
  const lane = e => {
    const node = el('span','progress-lane');
    node.setAttribute('aria-hidden','true');
    if (total(e) || e.status === 'COMPLETED') {
      const bar = el('i');
      const percent = total(e) ? Math.min(100,100 * e.progress / total(e)) : 100;
      bar.style.width = percent + '%';
      node.append(bar);
    }
    return node;
  };
  const safeDate = d => {
    if (!d || !Number.isInteger(d.year) || d.year < 1900 || d.year > 3000) return '';
    const month = Number.isInteger(d.month) && d.month >= 1 && d.month <= 12 ? d.month : null;
    const day = month && Number.isInteger(d.day) && d.day >= 1 && d.day <= 31 ? d.day : null;
    const date = new Date(Date.UTC(d.year,(month || 1)-1,day || 1));
    return new Intl.DateTimeFormat(LK_I18N.getLang(), { year:'numeric', ...(month ? {month:'short'} : {}), ...(day ? {day:'numeric'} : {}), timeZone:'UTC' }).format(date);
  };
  function normalize(raw, kind) {
    const m = raw?.media;
    // Fail closed for unknown age classification, and never render private entries.
    if (!m || raw.private === true || m.isAdult !== false || m.type !== kind || !int(m.id) || !statuses.slice(1).includes(raw.status)) return null;
    return {
      id: int(raw.id), mediaId:m.id, type:kind, status:raw.status,
      score:typeof raw.score === 'number' && Number.isFinite(raw.score) && raw.score > 0 && raw.score <= 100 ? raw.score : null,
      progress:int(raw.progress), progressVolumes:int(raw.progressVolumes), repeat:int(raw.repeat),
      updatedAt:int(raw.updatedAt) < 253402300800 ? int(raw.updatedAt) : 0, startedAt:raw.startedAt, completedAt:raw.completedAt,
      titles:Object.fromEntries(['romaji','english','native'].map(k=>[k,str(m.title?.[k])])),
      cover:imageURL(m.coverImage?.large), banner:imageURL(m.bannerImage),
      format:['TV','TV_SHORT','MOVIE','SPECIAL','OVA','ONA','MUSIC','MANGA','NOVEL','ONE_SHOT'].includes(m.format) ? m.format : '',
      year:int(m.seasonYear) || int(m.startDate?.year), episodes:int(m.episodes), chapters:int(m.chapters), volumes:int(m.volumes),
      genres:Array.isArray(m.genres) ? m.genres.filter(x=>typeof x==='string').map(str).filter(Boolean).slice(0,24) : []
    };
  }
  function apiError(code, retry = 0) {
    const e = new Error('AniList request failed');
    e.code = code; e.retry = retry; return e;
  }
  const retryTime = value => {
    if (!value) return 0;
    const seconds = Number(value);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.min(8e15-Date.now(),seconds * 1000);
    return Math.max(0, Date.parse(value)-Date.now()) || 0;
  };
  async function request(kind, chunk) {
    // Large collections are paced after a small initial batch, even when cached by the CDN.
    if (++requestsThisRefresh > 6) await new Promise(resolve=>setTimeout(resolve,2500));
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(), 25_000);
    try {
      const res = await fetch(API, {
        method:'POST', credentials:'omit', redirect:'error', cache:'no-store', referrerPolicy:'no-referrer',
        headers:{'Content-Type':'application/json','Accept':'application/json'},
        body:JSON.stringify({query,variables:{type:kind,chunk}}), signal:controller.signal
      });
      if (!res.ok) throw apiError(res.status,retryTime(res.headers.get('Retry-After')));
      const body = await res.json();
      if (body?.errors?.length) throw apiError(Number(body.errors[0]?.status) || 0);
      const data = body?.data?.MediaListCollection;
      if (!data || !Array.isArray(data.lists) || typeof data.hasNextChunk !== 'boolean' ||
          data.lists.some(list=>!Array.isArray(list?.entries))) throw apiError(0);
      return data;
    } finally { clearTimeout(timeout); }
  }
  async function collect(kind) {
    const entries = new Map();
    for (let chunk=1; chunk<=25; chunk++) {
      const data = await request(kind,chunk);
      for (const list of data.lists) for (const raw of list.entries) {
        const entry = normalize(raw,kind);
        if (!entry) continue;
        const old = entries.get(entry.mediaId);
        if (!old || old.updatedAt < entry.updatedAt) entries.set(entry.mediaId,entry);
      }
      if (!data.hasNextChunk) return [...entries.values()];
    }
    // Do not silently present truncated collections as a successful refresh.
    throw apiError(0);
  }
  function updateSync() {
    $('library-sync').dataset.state = syncState;
    const stamp = lastSuccess ? dateTime(lastSuccess) : '';
    const message = tr(syncKey, {time:stamp});
    $('sync-text').textContent = message + (syncState==='error' && stamp ? ' · ' + tr('lastGood',{time:stamp}) : '');
    $('library-refresh').disabled = busy || Date.now() < nextAllowed;
    $('library-refresh').title = !busy && Date.now() < nextAllowed ? tr('cooldown',{time:dateTime(nextAllowed)}) : tr('refresh');
    grid.setAttribute('aria-busy',String(busy && !library));
  }
  async function refresh(manual = false) {
    const now = Date.now();
    if (busy || now < nextAllowed || (!manual && (denied || document.hidden || now < nextAutomatic))) return;
    busy = true; requestsThisRefresh = 0;
    syncState = 'loading'; syncKey = library ? 'refreshing' : 'loading';
    updateSync();
    try {
      // Sequential, bounded collection requests, with no requests to AniList from the home page.
      const anime = await collect('ANIME');
      const manga = await collect('MANGA');
      library = {ANIME:anime, MANGA:manga};
      revision++;
      lastSuccess = Date.now();
      nextAutomatic = lastSuccess + INTERVAL;
      nextAllowed = lastSuccess + MIN_REFRESH;
      denied = false; failures = 0;
      syncState = 'ready'; syncKey = 'updated';
      updateGenres();
      renderAll();
      if (selected) {
        const item = library[selected.type].find(e=>e.mediaId===selected.mediaId);
        if (item) { selected=item; showDetail(item); }
        else closeDetail(true);
      }
    } catch (e) {
      syncState = 'error';
      const access = [401,403,404].includes(e.code);
      failures++;
      denied = access || (e.code!==429 && failures>=3);
      syncKey = e.code===429 ? 'limited' : access ? 'unavailable' : denied ? 'paused' : 'failed';
      // Access denial may reflect a privacy change; remove previous public data immediately.
      if (access) {
        library=null; lastSuccess=0; closeDetail(true);
        updateGenres(); renderAll();
      }
      const wait = e.code===429 ? Math.max(INTERVAL,e.retry || 0) : access ? INTERVAL : Math.min(60,5*3**(failures-1)) * 60_000;
      nextAutomatic = nextAllowed = Date.now()+wait;
    } finally {
      busy=false;
      updateSync();
      if (!library) renderAll();
    }
  }
  const entries = () => library?.[type] || [];
  function updateGenres() {
    const select = $('library-genre'), previous = select.value;
    const genres = [...new Set(entries().flatMap(e=>e.genres))].sort((a,b)=>a.localeCompare(b));
    select.replaceChildren(new Option(tr('all'),''),...genres.map(g=>new Option(genreLabel(g),g)));
    if (genres.includes(previous)) select.value=previous;
  }
  const genreLabel = g => {
    const key = 'genre_' + g.toLowerCase().replace(/[^a-z]+/g,'_').replace(/_$/,'');
    const label=tr(key);
    return label==='lib.'+key ? g : label;
  };
  function renderStats() {
    const parent=$('library-stats');
    parent.hidden=!library;
    parent.replaceChildren();
    if (!library) return;
    const all=[...library.ANIME,...library.MANGA], ratings=entries().filter(e=>e.score!==null);
    const stat = (value,label) => {
      const box=el('div','library-stat'); box.append(el('strong','',value),el('span','',label)); return box;
    };
    parent.append(
      stat(num(library.ANIME.length),tr('anime')),
      stat(num(library.MANGA.length),tr('manga')),
      stat(num(all.filter(e=>e.status==='COMPLETED').length),tr('COMPLETED')),
      stat(num(entries().reduce((n,e)=>n+e.progress,0)),tr(type==='ANIME'?'episodes':'chapters')),
      stat(ratings.length ? num(ratings.reduce((n,e)=>n+e.score,0)/ratings.length)+'/100' : '—',tr('meanScore'))
    );
  }
  function renderFilters() {
    const parent=$('library-filters'), focused=document.activeElement?.dataset?.status;
    parent.replaceChildren();
    for (const state of statuses) {
      const count=state==='ALL'?entries().length:entries().filter(e=>e.status===state).length;
      const b=el('button','status-filter');
      b.type='button'; b.dataset.status=state; b.setAttribute('aria-pressed',String(state===status));
      b.append(el('span','',statusLabel(state)),el('span','filter-count',library?num(count):'—'));
      parent.append(b);
      if (focused===state) b.focus({preventScroll:true});
    }
    for (const b of document.querySelectorAll('[data-type]')) {
      b.setAttribute('aria-pressed',String(b.dataset.type===type));
      b.querySelector('[data-count]').textContent=library?num(library[b.dataset.type].length):'—';
    }
  }
  function filtered() {
    const term=$('library-search').value.trim().toLocaleLowerCase();
    const genre=$('library-genre').value, sort=$('library-sort').value;
    const rows=entries().filter(e=>(status==='ALL'||e.status===status) && (!genre||e.genres.includes(genre)) &&
      (!term||Object.values(e.titles).some(s=>s.toLocaleLowerCase().includes(term))));
    const alphabet=(a,b)=>title(a).localeCompare(title(b),LK_I18N.getLang(),{numeric:true});
    return rows.sort((a,b)=>{
      if(sort==='score') return (b.score??-1)-(a.score??-1)||alphabet(a,b);
      if(sort==='year') return b.year-a.year||alphabet(a,b);
      if(sort==='title') return alphabet(a,b);
      return b.updatedAt-a.updatedAt||alphabet(a,b);
    });
  }
  function makeCard(entry) {
    const button=el('button','library-card');
    button.type='button'; button.dataset.entry=String(entry.mediaId);
    button.setAttribute('aria-label',title(entry)+' · '+statusLabel(entry.status,entry.type));
    const art=cover(entry);
    const badge=el('span','library-status',statusLabel(entry.status,entry.type));
    badge.dataset.state=entry.status; art.append(badge);
    if(entry.score!==null) art.append(el('span','library-score','★ '+num(entry.score)));
    const info=el('div','library-card-info');
    info.append(el('strong','library-card-title',title(entry)),
                el('span','library-card-meta',[format(entry),entry.year||''].filter(Boolean).join(' · ')),
                el('span','library-card-list-status',statusLabel(entry.status,entry.type)),
                el('span','library-progress',progressLabel(entry)),lane(entry));
    button.append(art,info);
    return button;
  }
  let renderedSignature='', revision=0;
  function renderGrid(append = false) {
    const rows=filtered(), visible=rows.slice(0,cap);
    const signature=revision+'|'+type+'|'+view+'|'+titleLanguage+'|'+LK_I18N.getLang()+'|'+visible.map(e=>[e.mediaId,e.updatedAt,e.status,e.score,e.progress].join(':')).join(',');
    grid.dataset.view=view;
    for (const b of document.querySelectorAll('button[data-view]')) b.setAttribute('aria-pressed',String(b.dataset.view===view));
    if (append) {
      const frag=document.createDocumentFragment();
      for (const e of visible.slice(grid.childElementCount)) frag.append(makeCard(e));
      grid.append(frag);
    } else if (signature!==renderedSignature) {
      const focused=grid.contains(document.activeElement)?document.activeElement.dataset.entry:null;
      const frag=document.createDocumentFragment();
      for (const e of visible) frag.append(makeCard(e));
      grid.replaceChildren(frag);
      if (focused) grid.querySelector('[data-entry="'+focused+'"]')?.focus({preventScroll:true});
    }
    renderedSignature=signature;
    $('library-result').textContent=library ? tr('results',{shown:num(visible.length),count:num(rows.length)}) : '';
    $('library-empty').hidden=!!visible.length || (!library&&syncState==='loading');
    $('library-empty').textContent=library ? tr('empty') : tr('noData');
    more.hidden=visible.length>=rows.length || !library;
  }
  function renderSpotlight() {
    const host=$('library-spotlight');
    LK_TILES?.release(host); host.replaceChildren();
    const entry=entries().reduce((latest,e)=>!latest||latest.updatedAt<e.updatedAt?e:latest,null);
    host.hidden=!entry;
    if (!entry) return;
    const button=el('button','library-feature shortcut'); button.type='button';
    button.dataset.entry=String(entry.mediaId); button.setAttribute('aria-label',tr('latest')+' · '+title(entry));
    const viewport=el('span','tile-viewport');
    const first=el('span','tile-face feature-face');
    const second=el('span','tile-face feature-alternate'); second.hidden=true;
    const image=cover(entry,true);
    first.append(image);
    const copy=el('span','feature-copy');
    copy.append(el('small','feature-label',tr('latest')),el('strong','',title(entry)),el('span','feature-meta',statusLabel(entry.status,entry.type)+' · '+progressLabel(entry)));
    first.append(copy);
    second.append(el('small','feature-label',tr('latest')),el('strong','',title(entry)),el('span','feature-meta',entry.score!==null?tr('rating')+' · '+num(entry.score)+'/100':progressLabel(entry)),el('span','feature-meta',entry.updatedAt?dateTime(entry.updatedAt*1000):''));
    viewport.append(first,second); button.append(viewport); host.append(button);
    LK_TILES?.register(viewport);
  }
  function renderAll() { renderStats(); renderFilters(); renderGrid(); renderSpotlight(); }
  function detailRow(parent,label,value) {
    if (value === '' || value === null || value === undefined) return;
    parent.append(el('dt','',label),el('dd','',value));
  }
  function showDetail(entry) {
    const host=$('library-detail-content');host.replaceChildren();
    const top=el('div','detail-top');
    if(entry.banner) {
      const img=el('img','detail-banner');img.alt='';img.referrerPolicy='no-referrer';img.onerror=()=>img.remove();img.src=entry.banner;top.append(img);
    }
    const layout=el('div','detail-heading');layout.append(cover(entry,true));
    const heading=el('div','detail-heading-copy');
    const h=el('h2','',title(entry));h.id='detail-title';
    heading.append(el('span','detail-kicker',tr(entry.type.toLowerCase())),h);
    const alternate=[...new Set(Object.values(entry.titles).filter(v=>v&&v!==title(entry)))];
    if (alternate.length) heading.append(el('p','detail-alt',alternate.join(' · ')));
    heading.append(el('span','detail-status',statusLabel(entry.status,entry.type)));
    const link=el('a','library-button',tr('openSource')+' ↗');
    link.href=urlFor(entry);link.target='_blank';link.rel='noreferrer';heading.append(link);
    layout.append(heading);top.append(layout);host.append(top);
    const info=el('div','detail-info');
    const metrics=el('div','detail-metrics');
    const score=el('div','detail-progress-card');
    score.append(el('small','',tr('rating')),el('strong','',entry.score===null?tr('unrated'):num(entry.score)+'/100'));
    const progress=el('div','detail-progress-card');
    progress.append(el('small','',tr('progress')),el('strong','',progressLabel(entry)),lane(entry));
    metrics.append(score,progress);info.append(metrics);
    const list=el('dl','detail-facts');
    detailRow(list,tr('format'),format(entry));
    detailRow(list,tr('year'),entry.year||'');
    if(entry.type==='MANGA'&&(entry.progressVolumes||entry.volumes)) detailRow(list,tr('volumes'),num(entry.progressVolumes)+(entry.volumes?' / '+num(entry.volumes):''));
    detailRow(list,tr('repeat'),num(entry.repeat));
    detailRow(list,tr('started'),safeDate(entry.startedAt));
    detailRow(list,tr('finished'),safeDate(entry.completedAt));
    detailRow(list,tr('recent'),entry.updatedAt?dateTime(entry.updatedAt*1000):'');
    info.append(list);
    if(entry.genres.length) {
      const chips=el('div','detail-genres');for(const g of entry.genres) chips.append(el('span','',genreLabel(g)));
      info.append(chips);
    }
    const source=el('p','detail-notice',tr('detailNote'));info.append(source);
    host.append(info);
  }
  function openEntry(event) {
    const b=event.target.closest('button[data-entry]');
    if(!b||!library||dialog.open)return;
    const entry=entries().find(e=>String(e.mediaId)===b.dataset.entry);
    if(!entry)return;
    opener=b; selected=entry; showDetail(entry);
    dialog.showModal();
    document.dispatchEvent(new Event('lk:dialog'));
    $('library-close').focus({preventScroll:true});
  }
  function closeDetail(immediate = false) {
    if (!dialog.open) return;
    if (closeAnimation) {
      if (!immediate) return;
      closeAnimation.cancel(); closeAnimation=null;
    }
    if(immediate || document.documentElement.dataset.still==='true' || !dialog.animate) { dialog.close(); return; }
    const transform=document.documentElement.dataset.theme==='metro'?'perspective(950px) rotateY(13deg) translateX(28px)':'translateY(18px) scale(.97)';
    closeAnimation=dialog.animate([{opacity:1,transform:'none'},{opacity:0,transform}],{duration:180,easing:'ease-in',fill:'forwards'});
    closeAnimation.onfinish=()=>{closeAnimation?.cancel();closeAnimation=null;dialog.close();};
  }
  dialog.addEventListener('close',()=>{
    selected=null;$('library-detail-content').replaceChildren();
    document.dispatchEvent(new Event('lk:dialog'));
    if(opener?.isConnected)opener.focus({preventScroll:true});
    opener=null;
  });
  dialog.addEventListener('cancel',e=>{e.preventDefault();closeDetail();});
  dialog.addEventListener('click',e=>{if(e.target===dialog)closeDetail();});
  $('library-close').addEventListener('click',()=>closeDetail());
  grid.addEventListener('click',openEntry);
  $('library-spotlight').addEventListener('click',openEntry);
  if (typeof installCardTilt==='function') installCardTilt(grid,'.library-card');
  $('library-refresh').addEventListener('click',()=>refresh(true));
  $('library-title-language').value=titleLanguage;
  $('library-title-language').addEventListener('change',e=>{titleLanguage=e.target.value;savePref('titles',titleLanguage);renderAll();});
  for(const b of document.querySelectorAll('[data-type]')) b.addEventListener('click',()=>{
    if(type===b.dataset.type)return;
    type=b.dataset.type;status='ALL';cap=STEP;updateGenres();renderAll();
  });
  $('library-filters').addEventListener('click',e=>{
    const b=e.target.closest('button[data-status]');
    if(b&&status!==b.dataset.status){status=b.dataset.status;cap=STEP;renderFilters();renderGrid();}
  });
  for(const b of document.querySelectorAll('button[data-view]')) b.addEventListener('click',()=>{
    view=b.dataset.view;savePref('view',view);renderGrid();
  });
  for(const id of ['library-genre','library-sort']) $(id).addEventListener('change',()=>{cap=STEP;renderGrid();});
  $('library-search').addEventListener('input',()=>{cap=STEP;renderGrid();});
  function loadMore() { if(more.hidden)return;cap+=STEP;renderGrid(true); }
  more.addEventListener('click',loadMore);
  if('IntersectionObserver' in window) {
    const observer=new IntersectionObserver(items=>{
      if(items.some(i=>i.isIntersecting)&&!more.hidden&&!document.hidden&&document.activeElement!==more)loadMore();
    },{rootMargin:'150px'});
    observer.observe(more);
  }
  document.addEventListener('lk:langchange',()=>{updateGenres();renderAll();updateSync();if(selected)showDetail(selected);});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){updateSync();refresh();}});
  setInterval(()=>{if(!document.hidden){updateSync();refresh();}},15_000);
  new MutationObserver(()=>{if(dialog.open&&closeAnimation&&document.documentElement.dataset.still==='true')closeDetail(true);})
    .observe(document.documentElement,{attributeFilter:['data-still']});
  renderAll();refresh();
})();
