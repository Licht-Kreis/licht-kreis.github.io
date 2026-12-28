(() => {
  const $ = id => document.getElementById(id);
  // Keep a readable page if a CDN still serves the previous language bundle.
  const fallback = {
    'bn.heading': "Banner schedule",
    'bn.characters': "Characters",
    'bn.equipment': "Equipment",
    'bn.post': "View in archive",
    'bn.missing': "This post is unavailable. Try refreshing the archive.",
    'bn.rank': "Rank",
    'bn.element': "Element",
    'bn.gear': "Equipment",
    'bn.character': "Character",
    'bn.title': "Character banners",
    'bn.schedule': "Schedule",
    'bn.history': "History",
    'bn.now': "Current banners",
    'bn.next': "Upcoming banners",
    'bn.past': "Past banners",
    'bn.follow': "Save banner",
    'bn.remove': "Remove from saved",
    'bn.fresh': "Debut",
    'bn.rerun': "Rerun",
    'bn.phase': "Phase {n}",
    'bn.zone': "Display time zone",
    'bn.local': "Local time",
    'bn.ends': "Ends in",
    'bn.starts': "Starts in",
    'bn.ended': "Ended",
    'bn.estimate': "Estimated dates",
    'bn.approx': "Approximate time",
    'bn.check': "Check your server in-game for exact times.",
    'bn.details': "Banner details",
    'bn.rate': "Featured",
    'bn.empty': "No published banners for this selection.",
    'bn.emptySaved': "Use the bookmark on a banner to save it here.",
    'bn.clear': "Show all games",
    'bn.days': "{n}d",
    'bn.art': "View full artwork",
    'bn.tba': "Dates pending confirmation",
    'bn.credits': "Schedules and portraits",
    'plan.games': "All games",
    'plan.source': "View announcement",
    'plan.load': "Loading…",
    'plan.error': "Couldn’t load the latest data.",
    'plan.retry': "Retry",
    'plan.stored': "Saved only for this session.",
    'plan.checked': "Checked {date}",
    'plan.cached': "Refresh failed. Last known results shown.",
  };
  function tr(key, args = {}) {
    const text = window.LK_I18N?.t(key, args);
    if (text && text !== key) return text;
    return (fallback[key] || key).replace(/\{(\w+)\}/g, (_, k) => args[k] ?? '');
  }
  const t = (key, args) => tr('bn.' + key, args);
  const el = (tag, text = '', cls = '') => {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = cls;
    return node;
  };
  const games = {
    Ananta: 'Ananta', BurnNorBlaze: 'Burn Nor Blaze', Miresi: 'Miresi: Invisible Future',
    MyriaSands: 'MyriaSands', NTE: 'Neverness to Everness', ReCadence: 'Rewinding Cadence',
    SilverPalace: 'Silver Palace',
  };
  const zones = ['local', 'UTC', 'America/Mexico_City', 'America/New_York', 'Europe/Berlin', 'Asia/Shanghai', 'Asia/Tokyo'];
  const params = new URLSearchParams(location.search);
  const zone = $('zone'), game = $('game'), results = $('results');
  const saved = new Set();
  let mode = ['history','watch'].includes(params.get('view')) ? params.get('view') : 'schedule';
  let kind = params.get('type') === 'equipment' ? 'equipment' : 'character';
  let data, timer, boundary, clocks = [];
  let initialZone = 'local';
  try {
    initialZone = localStorage.getItem('lk-banner-zone');
    for (const id of JSON.parse(localStorage.getItem('lk-banners') || '[]')) saved.add(id);
  } catch { /* Session only */ }

  function setup() {
    document.title = t('heading') + ' — Licht Kreis';
    document.querySelectorAll('[data-i18n^="bn."]').forEach(node => {
      node.textContent = tr(node.dataset.i18n);
    });
    zone.setAttribute('aria-label', t('zone'));
    game.setAttribute('aria-label', tr('plan.games'));
    $('views').setAttribute('aria-label', t('heading'));
    $('kinds').querySelectorAll('button').forEach(b => {
      b.querySelector('span').textContent = t(b.dataset.kind === 'equipment' ? 'equipment' : 'characters');
      b.onclick = () => { kind = b.dataset.kind; navigate(); };
    });
    const selected = game.value || params.get('game');
    const chosen = zone.value || initialZone;
    game.replaceChildren(new Option(tr('plan.games'), 'All'), ...Object.entries(games).map(([k,n]) => new Option(n,k)));
    game.value = Object.hasOwn(games, selected) ? selected : 'All';
    zone.replaceChildren(...zones.map(z => new Option(z === 'local' ? t('local') : z.split('/').pop().replaceAll('_',' '),z)));
    zone.value = zones.includes(chosen) ? chosen : 'local';
    $('views').querySelectorAll('button').forEach(b => {
      b.textContent = b.dataset.mode === 'watch' ? tr('arch.saved') : t(b.dataset.mode);
      b.onclick = () => { mode = b.dataset.mode; navigate(); };
    });
  }

  function navigate() {
    const url = new URL(location.href);
    if (kind === 'equipment') url.searchParams.set('type', kind);
    else url.searchParams.delete('type');
    if (game.value === 'All') url.searchParams.delete('game');
    else url.searchParams.set('game', game.value);
    if (mode === 'schedule') url.searchParams.delete('view');
    else url.searchParams.set('view', mode);
    if (location.protocol !== 'file:') history.replaceState(null, '', url);
    render();
  }

  function display(value) {
    if (!value) return '';
    const day = value.length === 10;
    const date = new Date(day ? value + 'T12:00:00Z' : value);
    const opts = { dateStyle: 'medium', timeZone: day ? 'UTC' : zone.value === 'local' ? undefined : zone.value };
    if (!day) opts.timeStyle = 'short';
    return new Intl.DateTimeFormat(window.LK_I18N?.getLang(), opts).format(date);
  }

  function period(row, now) {
    if (Date.parse(row.end) <= now) return 'past';
    if (row.start && Date.parse(row.start) > now) return 'next';
    return row.certainty === 'estimate' ? 'tba' : 'now';
  }

  function tick() {
    clearTimeout(timer);
    if (document.hidden || !data) return;
    const now = Date.now();
    if (now >= boundary) return render();
    const pad = n => String(n).padStart(2, '0');
    for (const {node, target} of clocks) {
      const left = Math.max(0, Math.ceil((target - now) / 1000));
      const days = Math.floor(left / 86400);
      node.textContent = (days ? t('days', { n: days }) + ' ' : '') +
        [Math.floor(left / 3600) % 24, Math.floor(left / 60) % 60, left % 60].map(pad).join(':');
    }
    if (Number.isFinite(boundary)) timer = setTimeout(tick, 1010 - now % 1000);
  }

  function source(href, label) {
    const a = el('a', label);
    if (/^https:\/\/(x\.com|gachafans\.com)\//.test(href)) a.href = href;
    a.target = '_blank';
    a.rel = 'noreferrer';
    return a;
  }

  function artwork(row) {
    const cover = el('button', '', 'cover');
    cover.setAttribute('aria-label', t('art') + ' · ' + row.name);
    const img = el('img');
    img.alt = row.name;
    img.loading = 'lazy';
    const graphic = () => {
      cover.classList.add('portrait');
      cover.append(el('span', row.name));
    };
    if (!row.poster) graphic();
    img.onerror = () => {
      if (row.portrait && !cover.classList.contains('portrait')) {
        graphic();
        img.src = row.portrait;
      } else {
        cover.replaceChildren(el('span', row.name));
        cover.classList.add('portrait');
        cover.disabled = true;
      }
    };
    img.src = row.poster || row.portrait || '../../branding/licht-kreis-mark.svg';
    cover.append(img);
    cover.onclick = () => {
      $('art-name').textContent = row.name + ' · ' + row.title;
      const full = $('art-view').querySelector('img');
      full.src = img.src;
      full.alt = row.name;
      $('art-view').showModal();
    };
    return cover;
  }

  function bookmark(row) {
    const b = el('button', '', 'pin');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';
    function sync() {
      b.title = t(saved.has(row.id) ? 'remove' : 'follow');
      b.setAttribute('aria-label', b.title + ' · ' + row.name);
      b.setAttribute('aria-pressed', saved.has(row.id));
    }
    b.onclick = () => {
      if (saved.has(row.id)) saved.delete(row.id);
      else saved.add(row.id);
      try { localStorage.setItem('lk-banners', JSON.stringify([...saved])); }
      catch { $('notice').textContent = tr('plan.stored'); }
      sync();
      if (mode === 'watch') {
        render();
        $('views').querySelector('[aria-pressed=true]').focus({preventScroll:true});
      }
    };
    sync();
    return b;
  }

  function card(row, state) {
    const card = el('article', '', 'board ' + state);
    card.dataset.hero = row.id;
    const top = el('div', '', 'game-line');
    const logo = el('img');
    logo.alt = '';
    logo.width = logo.height = 29;
    logo.onerror = () => { logo.onerror = null; logo.src = '../../branding/licht-kreis-mark.svg'; };
    logo.src = '../icons/' + row.game + (row.game === 'MyriaSands' ? '.png' : '.jpg');
    top.append(logo, el('span', games[row.game] || row.game));
    if (row.version && row.phase) top.append(el('small', 'v' + row.version + ' · ' + t('phase', {n:row.phase})));
    const body = el('div', '', 'info');
    const head = el('div', '', 'name-line');
    head.append(el('h3', row.name), el('span', t(row.rerun ? 'rerun' : 'fresh'), 'debut'), bookmark(row));
    const title = el('p', row.title, 'subtitle');
    const dates = el('div', '', 'timing');
    if (state === 'now' || state === 'next') {
      const node = el('strong');
      const target = Date.parse(state === 'now' ? row.end : row.start);
      clocks.push({node, target});
      dates.append(el('span', t(state === 'now' ? 'ends' : 'starts')), node);
    } else dates.append(el('span', t(state === 'past' ? 'ended' : 'tba')));
    const range = el('div', [display(row.start), display(row.end)].filter(Boolean).join(' – '), 'dates');
    body.append(head, title, dates, range);
    if (row.certainty !== 'confirmed') body.append(el('small', t(row.certainty), 'uncertain'));
    const tags = el('div', '', 'traits');
    const traits = {rank: row.game === 'NTE' ? 'S-Class' : '5 ★', element: row.element,
      gear: kind === 'equipment' ? (row.game === 'NTE' ? 'Arc' : 'Motive') : row.gear,
      character: row.character};
    for (const [key, name] of Object.entries(traits)) {
      if (!name) continue;
      const chip = el('span', name, key);
      chip.title = t(key);
      chip.setAttribute('aria-label', chip.title + ' · ' + name);
      tags.append(chip);
    }
    body.append(tags);
    if (row.lineup) body.append(el('div', t('rate') + ' · ' + row.lineup, 'lineup'));
    const links = el('div', '', 'board-links');
    if (/^\d+$/.test(row.archiveId)) {
      const jump = el('a', tr('bn.post'), 'in-app');
      jump.href = '../?post=' + row.archiveId;
      links.append(jump);
    } else if (row.post) links.append(source(row.post, tr('plan.source')));
    if (row.url !== row.post && !(row.archiveId && row.url.startsWith('https://x.com/'))) {
      links.append(source(row.url, row.url.startsWith('https://x.com/') ? tr('plan.source') : t('details')));
    }
    body.append(links);
    card.append(top, artwork(row), body);
    return card;
  }

  function render() {
    if (!data) return;
    results.replaceChildren();
    $('views').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    $('kinds').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.kind === kind));
    const rows = data.banners.filter(r => (r.kind || 'character') === kind && (game.value === 'All' || r.game === game.value) &&
      (mode !== 'watch' || saved.has(r.id)));
    const now = Date.now();
    clocks = [];
    boundary = Infinity;
    for (const r of rows) {
      for (const time of [Date.parse(r.start),Date.parse(r.end)]) if (time > now) boundary = Math.min(boundary,time);
    }
    for (const state of ['now','next','tba','past']) {
      if (mode !== 'watch' && (state === 'past') !== (mode === 'history')) continue;
      const group = rows.filter(r => period(r, now) === state);
      if (!group.length) continue;
      if (state === 'next') group.sort((a,b) => Date.parse(a.start)-Date.parse(b.start));
      if (state === 'past') group.sort((a,b) => Date.parse(b.end)-Date.parse(a.end));
      const heading = el('h2', t(state), 'group-title ' + state);
      heading.append(el('span', String(group.length)));
      const grid = el('div', '', 'board-grid');
      for (const r of group) grid.append(card(r, state));
      results.append(heading, grid);
    }
    if (!results.childElementCount) {
      const empty = el('div', t(mode === 'watch' && !saved.size ? 'emptySaved' : 'empty'), 'board-empty');
      if (game.value !== 'All') {
        const all = el('button', t('clear'));
        all.onclick = () => { game.value = 'All'; navigate(); };
        empty.append(all);
      }
      results.append(empty);
    }
    const footer = el('div', '', 'board-status');
    footer.append(el('p', t('check')));
    for (const [id, info] of Object.entries(data.sources)) {
      if (game.value !== 'All' && game.value !== id) continue;
      const parts = [games[id]];
      if (info.checked) parts.push(tr('plan.checked', {date:display(info.checked)}));
      if (info.failed) parts.push(tr('plan.cached'));
      footer.append(el('span', parts.join(' · ')));
    }
    results.append(footer);
    tick();
  }

  let lastCheck = 0, busy = false;
  async function load() {
    if (busy) return;
    busy = true;
    lastCheck = Date.now();
    results.setAttribute('aria-busy', 'true');
    if (!data) results.replaceChildren(el('p', tr('plan.load')));
    try {
      const response = await fetch('schedule.json', {cache:'no-cache'});
      if (!response.ok) throw Error(response.status);
      const next = await response.json();
      if (!Array.isArray(next.banners) || !next.sources) throw Error('Invalid schedule');
      if (data && JSON.stringify(data) === JSON.stringify(next)) return;
      $('notice').textContent = '';
      data = next;
      render();
    } catch (e) {
      console.warn(e);
      if (data) { $('notice').textContent = tr('plan.cached'); return; }
      const retry = el('button', tr('plan.retry'));
      retry.onclick = load;
      results.replaceChildren(el('p', tr('plan.error')),retry);
    } finally { busy = false; results.setAttribute('aria-busy', 'false'); }
  }

  $('dismiss').onclick = () => $('art-view').close();
  $('art-view').onclick = e => { if (e.target === $('art-view')) $('art-view').close(); };
  game.onchange = navigate;
  zone.onchange = () => {
    try { localStorage.setItem('lk-banner-zone', zone.value); } catch {}
    render();
  };
  document.addEventListener('lk:langchange', () => { setup(); render(); });
  function checkSchedule() {
    if (!document.hidden && Date.now() - lastCheck >= 900000) load();
  }
  document.addEventListener('visibilitychange', () => { tick(); checkSchedule(); });
  window.addEventListener('pageshow', () => { tick(); checkSchedule(); });
  setInterval(checkSchedule, 900000);
  setup();
  load();
})();
