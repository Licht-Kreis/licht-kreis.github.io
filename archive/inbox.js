/* The notification cache is intentionally independent: an alert isn't a visit. */
function createInbox() {
  const words = {
    inbox:['Inbox','Bandeja de entrada','Posteingang','受信箱'],
    fresh:['New','Nuevos','Neu','新着'],
    unread:['All unread','Sin leer','Ungelesen','未読すべて'],
    seen:['Clear new labels','Quitar etiquetas de nuevos','Neu-Markierung entfernen','新着マークを消す'],
    mark:['Mark as read','Marcar como leído','Als gelesen markieren','既読にする'],
    since:['Since your last visit','Desde tu última visita','Seit deinem letzten Besuch','前回のアクセス以降'],
    baseline:['New arrivals will appear here from now on.','Aquí aparecerán las nuevas publicaciones a partir de ahora.','Neue Beiträge erscheinen ab jetzt hier.','これから届く投稿がここに表示されます。'],
    quiet:['No new posts','No hay publicaciones nuevas','Keine neuen Beiträge','新着投稿はありません'],
    done:['All caught up','Estás al día','Alles gelesen','すべて既読です'],
    local:['Visit history is temporary.','El historial de visitas es temporal.','Der Verlauf ist nur vorübergehend verfügbar.','アクセス履歴は一時的です。'],
    limited:['Recent posts only. Refresh to retry history.','Solo publicaciones recientes. Actualiza para volver a cargar el historial.','Nur aktuelle Beiträge. Zum Laden des Verlaufs aktualisieren.','最近の投稿のみです。更新して履歴を再取得してください。'],
    archive:['Full archive','Archivo completo','Gesamtes Archiv','アーカイブ全体'],
    loading:['Loading history…','Cargando historial…','Verlauf wird geladen…','履歴を読み込み中…'],
    more:['Show more','Mostrar más','Mehr anzeigen','もっと見る'],
    load:['Show arrivals in feed','Ver en el feed','Im Feed anzeigen','フィードに表示']
  };
  const t = key => words[key][['en','es-419','de','ja'].indexOf(currentLocale())] || words[key][0];
  GLYPHS.inbox = '<path d="M3 13 6 4h12l3 9v7H3zM3 13h6l1 3h4l1-3h6"/>';
  GLYPHS.fresh = '<path d="m10 4 2.1 6 5.9 2-5.9 2-2.1 6-2.1-6L2 12l5.9-2zM19 2v6m-3-3h6"/>';
  const dialog = $('inbox-dialog'), box = $('inbox-list'), feeds = $('inbox-feeds');
  const storageKey = 'lk-inbox-v1';
  const fresh = new Set(), records = new Map();
  let known = new Set(), since = 0, checked = 0, temporary = false;
  let complete = false, partial = false, loading = false, revision = 0;
  let filter = 'All', onlyNew = false, limit = 20, pending = 0, focusRow = null;

  function restore(data) {
    if (!Array.isArray(data?.ids) || !Number.isFinite(data.checked) || data.checked <= 0) return;
    since = data.checked;
    complete = data.complete === true;
    known = new Set(data.ids.filter(id => typeof id === 'string'));
    fresh.clear();
    if (records.size) record(Array.from(records.values()));
  }
  try { restore(JSON.parse(localStorage.getItem(storageKey))); } catch { temporary = true; }
  const state = () => ({complete, checked: checked || since, ids: [...known]});
  const isNew = id => fresh.has(id) && !read.has(id);
  function record(items) {
    if (!items.length) return;
    // Compare stable IDs, not publication times. A delayed RSS post still counts.
    const baseline = checked || since;
    records.clear();
    for (const p of items) {
      if (!p?.id || records.has(p.id)) continue;
      if (baseline && (complete || !p.monthPath) && !known.has(p.id) && !read.has(p.id)) fresh.add(p.id);
      records.set(p.id,p);
      known.add(p.id);
    }
    if (!records.size) return;
    if (!partial) complete = true;
    checkpoint();
  }
  // A tab opened in the background is not a visit until it becomes visible.
  function checkpoint() {
    if (document.hidden) {
      document.addEventListener('visibilitychange',checkpoint,{once:true});
      return;
    }
    checked = Date.now();
    try {
      localStorage.setItem(storageKey,JSON.stringify(state()));
      temporary = false;
    } catch { temporary = true; }
  }
  // One optional history request, shared by all filters. A missing index must
  // never keep the main feed from loading or label old posts as arrivals.
  async function index(data) {
    if (!data.archive_months?.length) return;
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(),3000);
    try {
      const response = await fetch('inbox-index.json',{cache:'no-cache',signal:controller.signal});
      if (!response.ok) return;
      const result = await response.json();
      if (result.updated !== data.updated) return;
      for (const m of data.archive_months) {
        const rows = result.history?.[m.path];
        if (Array.isArray(rows) && rows.length === m.count && rows.every(row =>
          Array.isArray(row) && typeof row[0] === 'string' && typeof row[1] === 'string')) m.inbox = rows;
      }
    } catch { /* The recent feed still works offline. */ }
    finally { clearTimeout(timeout); }
  }
  function receive(data) {
    const version = ++revision;
    loading = !!data.archive_months?.length;
    partial = loading;
    record(data.posts);
    update();
    if (!loading) return;
    // Render recent posts without waiting for the index, then reconcile by ID.
    index(data).then(()=>{
      if (version !== revision) return;
      loading = false;
      partial = data.archive_months.some(m=>!m.inbox);
      mergeHistory(data);
    });
  }
  function mergeHistory(data) {
    const items = [...data.posts];
    for (const month of data.archive_months || []) {
      if (!/^history\/(?:\d{4}-\d{2}|unknown)\.json$/.test(month.path)) continue;
      for (const [id,channel,date,text] of month.inbox || []) {
        items.push({id,channel,date,text,monthPath:month.path});
      }
    }
    record(items);
    update();
  }
  function counts() {
    const values = new Map([['All',[0,0]]]);
    for (const p of records.values()) {
      if (!values.has(p.channel)) values.set(p.channel,[0,0]);
      if (read.has(p.id)) continue;
      for (const k of [p.channel,'All']) {
        const pair = values.get(k);
        pair[1]++;
        if (isNew(p.id)) pair[0]++;
      }
    }
    return values;
  }
  function update() {
    const totals = counts();
    const [n,u] = totals.get('All');
    const trigger = $('inbox');
    decorate(trigger,'inbox',t('inbox'));
    trigger.classList.toggle('has-new',!!n);
    const number = el('strong',n ? t('fresh')+' · '+n : String(u));
    trigger.append(number);
    trigger.title = (loading ? t('loading') : partial ? t('limited') : t('archive'))+' · '+t('fresh')+' · '+n+' / '+t('unread')+' · '+u;
    trigger.setAttribute('aria-label',t('inbox')+' · '+trigger.title);
    if (dialog.open && !$('detail').open && focusRow===null) render(totals);
  }
  function change(nextFilter, nextMode) {
    filter = nextFilter;
    onlyNew = nextMode;
    limit = 20;
    box.scrollTop = 0;
    $('inbox-error').hidden = true;
    pending++;
    render(counts());
  }
  function flag() {
    const node = el('span', '', 'mail-flag');
    node.append(icon('fresh'),document.createTextNode(t('fresh')));
    return node;
  }
  function stamp(date) {
    const time = new Date(date);
    return date && Number.isFinite(+time) ? time.toLocaleString(currentLocale(),
      {month:'short',day:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit'}) : '';
  }
  async function openItem(p, trigger, index) {
    const token = ++pending;
    $('inbox-error').hidden = true;
    const active = () => dialog.open && !dialog.classList.contains('closing') && token === pending;
    try {
      let item = posts.find(row => row.id === p.id);
      if (!item && p.monthPath) {
        trigger.setAttribute('aria-busy','true');
        const response = await fetch(p.monthPath,{cache:'no-cache'});
        if (!response.ok) throw Error();
        const raw = (await response.json()).posts.find(row => row.id === p.id);
        if (!raw) throw Error();
        item = preprocessPost(raw);
      }
      if (!active()) return;
      focusRow = index;
      openDetails(item || preprocessPost(p), trigger);
    } catch {
      if (active()) {
        $('inbox-error').textContent = tr('bn.missing');
        $('inbox-error').hidden = false;
      }
    } finally {
      trigger.removeAttribute('aria-busy');
    }
  }
  function refocus(index) {
    const rows = box.querySelectorAll('.mail-open');
    (rows[Math.min(index,rows.length-1)] || $(onlyNew?'inbox-new':'inbox-unread')).focus({preventScroll:true});
  }
  function row(p,index) {
    const line = el('div','','mail-row');
    const open = button('', () => openItem(p,open,index));
    open.className = 'mail-open';
    const meta = el('span','','mail-meta');
    meta.append(el('strong',chName(p.channel)));
    if (isNew(p.id)) meta.append(flag());
    meta.append(el('time',stamp(p.date)));
    const snippet = plainSnippet(p.text || p.title) || tr('dlg.transmission');
    open.append(meta,el('span',snippet,'mail-snippet'));
    const mark = button('',() => {
      pending++;
      read.add(p.id);
      persist();
      syncRead();
      refocus(index);
    });
    mark.title = t('mark');
    mark.setAttribute('aria-label',mark.title+' · '+snippet);
    mark.className = 'mail-mark';
    mark.append(icon('read'));
    line.append(open,mark);
    return line;
  }
  function render(totals) {
    if (!totals.has(filter)) filter='All';
    const [n,u] = totals.get(filter);
    $('inbox-title').textContent = t('inbox');
    const subtitle = since ? t('since')+' · '+stamp(since) : t('baseline');
    $('inbox-since').textContent = loading ? t('loading') : partial ? t('limited') :
      temporary ? t('local') : t('archive')+' · '+subtitle;
    decorate($('inbox-close'),'close',tr('dlg.close'));
    feeds.setAttribute('aria-label',tr('arch.channelsAria'));
    const keys = [...totals.keys()].filter(k=>k!=='All').sort((a,b)=>chName(a).localeCompare(chName(b)));
    const active = document.activeElement;
    const keep = feeds.contains(active) ? active.dataset.feed : null;
    const scroll = feeds.scrollLeft;
    feeds.replaceChildren();
    for (const name of ['All',...keys]) {
      const [newCount,unread] = totals.get(name);
      const btn = button('',()=>change(name,onlyNew));
      btn.dataset.feed = name;
      btn.setAttribute('aria-pressed',String(name === filter));
      btn.append(channelAvatar(name),el('span',chName(name)));
      if (newCount) btn.append(el('b', '+'+newCount));
      btn.append(el('small',String(unread)));
      btn.setAttribute('aria-label',chName(name)+' · '+t('fresh')+' '+newCount+' · '+t('unread')+' '+unread);
      feeds.append(btn);
      if (keep===name) btn.focus({preventScroll:true});
    }
    feeds.scrollLeft = scroll;
    if (keep) feeds.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
    for (const [btn,glyph,label,count,selected] of [
      [$('inbox-new'),'fresh',t('fresh'),n,onlyNew],
      [$('inbox-unread'),'unread',t('unread'),u,!onlyNew]
    ]) {
      decorate(btn,glyph,label+' · '+count);
      btn.setAttribute('aria-pressed',String(selected));
    }
    decorate($('inbox-seen'),'read',t('seen'));
    $('inbox-seen').hidden = !n;
    const matches = Array.from(records.values()).filter(p=>!read.has(p.id) &&
      (filter==='All' || p.channel===filter) && (!onlyNew || isNew(p.id)));
    matches.sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0));
    const fragment = document.createDocumentFragment();
    if (!matches.length) {
      const empty = el('div','','mail-empty');
      empty.append(icon('inbox'),el('strong',t(onlyNew?'quiet':'done')));
      fragment.append(empty);
    }
    matches.slice(0,limit).forEach((p,i)=>fragment.append(row(p,i)));
    if (matches.length>limit) {
      const more = button('',()=>{const first=limit;limit+=20;render(totals);refocus(first);});
      more.className='mail-more';
      fragment.append(decorate(more,'next',t('more')));
    }
    box.replaceChildren(fragment);
  }
  function syncRead() {
    for (const card of $('gallery').querySelectorAll('.card')) markCardState(card,{id:card.dataset.postId});
    if (unreadOnly && !$('detail').open) reset({skipAnimation:true});
    else updateCounts();
  }
  $('inbox').onclick = () => {
    change('All',counts().get('All')[0]>0);
    openDialog(dialog);
    box.scrollTop=feeds.scrollLeft=0;
  };
  $('inbox-new').onclick = () => change(filter,true);
  $('inbox-unread').onclick = () => change(filter,false);
  $('inbox-seen').onclick = () => {
    for (const p of records.values()) if (filter==='All' || p.channel===filter) fresh.delete(p.id);
    syncRead();
    $(onlyNew?'inbox-new':'inbox-unread').focus();
  };
  $('inbox-close').onclick = () => closeDialog(dialog);
  dialog.addEventListener('close',()=>{pending++;focusRow=null;});
  $('detail').addEventListener('close',()=>{
    if (dialog.open && focusRow !== null) {
      render(counts());
      refocus(focusRow);
      focusRow = null;
    }
  });
  window.addEventListener('storage', e=>{
    if (e.key !== 'lk-read') return;
    read.clear();
    for (const id of loadSet('lk-read')) read.add(id);
    syncRead();
  });
  return {indexed:()=>!partial,receive,update,isNew,state,restore, label:()=>t('fresh'), load:()=>t('load')};
}

// One delegated listener. Only the card under the mouse is measured and animated.
function installCardTilt() {
  const gallery = $('gallery');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let card, frame = 0, clientX, clientY, rect;
  function leave() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (card) {
      card.classList.remove('tilting');
      card.style.removeProperty('--tilt-x');
      card.style.removeProperty('--tilt-y');
      card = null;
    }
  }
  function draw() {
    frame = 0;
    if (!card?.isConnected) return leave();
    const metro = document.documentElement.dataset.theme==='metro';
    const amount = metro ? 6 : 3.6;
    const relative = v => Math.min(1,Math.max(-1,2*v-1));
    const x = relative((clientX-rect.left)/rect.width);
    const y = relative((clientY-rect.top)/rect.height);
    card.style.setProperty('--tilt-x',(-y*amount).toFixed(2)+'deg');
    card.style.setProperty('--tilt-y',(x*amount).toFixed(2)+'deg');
    card.classList.add('tilting');
  }
  gallery.addEventListener('pointermove',e=>{
    if (e.pointerType!=='mouse' || e.buttons || reducedMotion() ||
        !['metro','fluent'].includes(document.documentElement.dataset.theme)) return leave();
    const next = e.target.closest('.card');
    if (!next || e.target.closest('video')) return leave();
    if (next!==card) {
      leave();
      card=next;
      rect=card.getBoundingClientRect();
    }
    clientX=e.clientX;
    clientY=e.clientY;
    if (!frame) frame=requestAnimationFrame(draw);
  },{passive:true});
  for (const name of ['pointerleave','pointercancel','pointerdown']) gallery.addEventListener(name,leave);
  for (const name of ['scroll','blur','resize']) window.addEventListener(name,leave,{passive:true});
  document.addEventListener('lk:dialog',leave);
  motion.addEventListener('change',leave);
  new MutationObserver(leave).observe(document.documentElement,{attributes:true,attributeFilter:['data-still','data-theme']});
}
