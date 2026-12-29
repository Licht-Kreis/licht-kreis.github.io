(() => {
  const $ = id => document.getElementById(id);
  // Keep a readable page if a CDN still serves the previous language bundle.
  const fallback = {
    'bn.resets': "Server resets",
    'bn.servers': "All servers",
    'bn.server': "Server",
    'bn.america': "Americas",
    'bn.europe': "Europe",
    'bn.asia': "Asia",
    'bn.sea': "Southeast Asia",
    'bn.hmt': "HK / MO / TW",
    'bn.daily': "Daily",
    'bn.weekly': "Weekly · Mon",
    'bn.clock': "Server time",
    'bn.unverified': "No verified reset schedule",
    'bn.unknown': "Servers unconfirmed",
    'bn.ranges': "Dates by server",
    'bn.offsets': "Server offsets are estimates. Check in-game for changes.",
    'bn.guide': "Reset guide",
    'bn.new': "New",
    'bn.related': "{name} in archive",
    'bn.none': "No schedules for this server.",
    'bn.soonest': "Next deadline",
    'bn.observed': "Next resets in {zone}",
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
  const server = $('server');
  const fresh = new Set();
  let known;
  try {
    const ids = JSON.parse(localStorage.getItem('lk-board-ids'));
    if (Array.isArray(ids)) known = new Set(ids);
  } catch {}
  const zones = ['local', 'UTC', 'America/Mexico_City', 'America/New_York', 'Europe/Berlin', 'Asia/Shanghai', 'Asia/Tokyo'];
  const params = new URLSearchParams(location.search);
  const zone = $('zone'), game = $('game'), results = $('results');
  const saved = new Set();
  let mode = ['history','watch'].includes(params.get('view')) ? params.get('view') : 'schedule';
  let kind = ['equipment','resets'].includes(params.get('type')) ? params.get('type') : 'character';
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
      b.querySelector('span').textContent = t(b.dataset.kind === 'character' ? 'characters' : b.dataset.kind);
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

  function serverOptions(selected = server.value || params.get('server')) {
    const regions = new Set();
    for (const [id, config] of Object.entries(data.servers || {})) {
      if (game.value === 'All' || game.value === id) {
        for (const region of Object.keys(config.offsets)) regions.add(region);
      }
    }
    server.setAttribute('aria-label', t('server'));
    server.replaceChildren(new Option(t('servers'), 'All'), ...Array.from(regions, r => new Option(t(r), r)));
    server.value = regions.has(selected) ? selected : 'All';
    server.disabled = !regions.size;
  }

  function navigate() {
    const url = new URL(location.href);
    if (server.value && server.value !== 'All') url.searchParams.set('server', server.value);
    else url.searchParams.delete('server');
    if (kind !== 'character') url.searchParams.set('type', kind);
    else url.searchParams.delete('type');
    if (game.value === 'All') url.searchParams.delete('game');
    else url.searchParams.set('game', game.value);
    if (mode === 'schedule' || kind === 'resets') url.searchParams.delete('view');
    else url.searchParams.set('view', mode);
    if (location.protocol !== 'file:') history.replaceState(null, '', url);
    render();
  }

  function display(value, short = false) {
    if (!value) return '';
    const day = value.length === 10;
    const date = new Date(day ? value + 'T12:00:00Z' : value);
    const opts = { dateStyle: 'medium', timeZone: day ? 'UTC' : zone.value === 'local' ? undefined : zone.value };
    if (!day) opts.timeStyle = !short && date.getUTCSeconds() ? 'medium' : 'short';
    return new Intl.DateTimeFormat(window.LK_I18N?.getLang(), opts).format(date);
  }

  function period(row, now) {
    if (Date.parse(row.end) <= now) return 'past';
    if (row.start && Date.parse(row.start) > now) return 'next';
    return row.certainty === 'estimate' ? 'tba' : 'now';
  }

  function watchBoundary(value, now) {
    const time = Date.parse(value);
    if (time > now) boundary = Math.min(boundary, time);
  }

  // One card per banner. A phase stays current until the last regional window closes.
  function scoped(row, now) {
    const groups = new Map();
    for (const [id, range] of Object.entries(row.windows || {})) {
      if (server.value !== 'All' && server.value !== id) continue;
      const key = [range.start, range.end].join('/');
      if (!groups.has(key)) groups.set(key, {...range, regions: []});
      groups.get(key).regions.push(t(id));
    }
    const ranges = [...groups.values()];
    if (!ranges.length && server.value !== 'All') return null;
    for (const range of ranges.length ? ranges : [row]) {
      watchBoundary(range.start, now);
      watchBoundary(range.end, now);
    }
    const priority = {now:0, next:1, past:2};
    function score(range) {
      const state = period(range, now);
      const time = Date.parse(state === 'next' ? range.start : range.end);
      return priority[state] * 1e14 + (state === 'past' ? -time : time);
    }
    ranges.sort((a,b) => score(a) - score(b));
    return {...row, ...ranges[0], ranges};
  }

  function regionInfo(row) {
    if (!row.ranges.length) return el('div', t('unknown'), 'region-note');
    const names = r => r.regions.join(' · ');
    if (row.ranges.length === 1) return el('div', names(row), 'region-note');
    const details = el('details', '', 'region-note');
    details.append(el('summary', t('ranges')));
    for (const r of row.ranges) {
      details.append(el('strong', names(r)), el('div', [display(r.start), display(r.end)].filter(Boolean).join(' – ')));
    }
    return details;
  }

  function resetTarget(now, hour, offset, weekly) {
    const day = 86400000;
    const serverNow = now + offset * 3600000;
    let date = Math.floor(serverNow / day) * day;
    if (weekly) date += (8 - new Date(date).getUTCDay()) % 7 * day;
    const reset = date + (hour - offset) * 3600000;
    return reset > now ? reset : reset + (weekly ? 7 : 1) * day;
  }

  function gameLine(id) {
    const top = el('div', '', 'game-line');
    const logo = el('img');
    logo.alt = '';
    logo.width = logo.height = 29;
    logo.onerror = () => { logo.onerror = null; logo.src = '../../branding/licht-kreis-mark.svg'; };
    logo.src = '../icons/' + id + (id === 'MyriaSands' ? '.png' : '.jpg');
    top.append(logo, el('span', games[id] || id));
    return top;
  }

  function renderResets(now) {
    const grid = el('div', '', 'reset-grid');
    const pending = el('div', '', 'pending-games');
    const label = zone.value === 'local' ? Intl.DateTimeFormat().resolvedOptions().timeZone : zone.value;
    for (const id of Object.keys(games)) {
      if (game.value !== 'All' && game.value !== id) continue;
      const config = data.servers?.[id];
      if (!config) {
        if (server.value === 'All') pending.append(gameLine(id));
        continue;
      }
      const groups = new Map();
      for (const [region, offset] of Object.entries(config.offsets)) {
        if (server.value !== 'All' && server.value !== region) continue;
        if (!groups.has(offset)) groups.set(offset, []);
        groups.get(offset).push(t(region));
      }
      if (!groups.size) continue;
      const panel = el('article', '', 'reset-panel');
      panel.dataset.game = id;
      const top = gameLine(id);
      top.append(source(config.source, t('guide')));
      panel.append(top);
      for (const [offset, regions] of groups) {
        const block = el('div', '', 'reset-block');
        const heading = el('h3', regions.join(' · '));
        const utc = 'UTC' + (offset >= 0 ? '+' : '') + offset;
        const wall = el('small', String(config.hour).padStart(2,'0') + ':00 ' + utc);
        wall.title = t('clock');
        heading.append(wall);
        block.append(heading);
        for (const kind of ['daily','weekly']) {
          const target = resetTarget(now, config.hour, offset, kind === 'weekly');
          const node = el('strong');
          const line = el('div', '', 'reset-time');
          const iso = new Date(target).toISOString();
          const date = el('time', display(iso));
          date.dateTime = iso;
          line.append(el('span', t(kind)), date, node);
          block.append(line);
          clocks.push({node, target});
          boundary = Math.min(boundary, target);
        }
        panel.append(block);
      }
      grid.append(panel);
    }
    if (grid.childElementCount) {
      const city = label.split('/').pop().replaceAll('_',' ');
      results.append(el('h2', t('observed', {zone: city}), 'group-title'), grid, el('p', t('offsets'), 'reset-note'));
    }
    if (pending.childElementCount) results.append(el('h2', t('unverified'), 'group-title'), pending);
    if (!pending.childElementCount && !grid.childElementCount) results.append(el('div', t('none'), 'board-empty'));
    tick();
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
    if (/^https:\/\/(x\.com|gachafans\.com|ntequicktools\.pages\.dev|spcompanion\.com)\//.test(href)) a.href = href;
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
    const top = gameLine(row.game);
    if (fresh.has(row.id) && state !== 'past') {
      card.classList.add('arrival');
      top.append(el('b', t('new'), 'arrival-tag'));
    }
    if (row.version && row.phase) top.append(el('small', 'v' + row.version + ' · ' + t('phase', {n:row.phase})));
    const body = el('div', '', 'info');
    const head = el('div', '', 'name-line');
    head.append(el('h3', row.name), el('span', t(row.rerun ? 'rerun' : 'fresh'), 'debut'), bookmark(row));
    const title = el('p', row.title, 'subtitle');
    const dates = el('div', '', 'timing');
    if (state === 'now' || (state === 'next' && row.certainty !== 'estimate' && row.start.length > 10)) {
      const node = el('strong');
      const target = Date.parse(state === 'now' ? row.end : row.start);
      clocks.push({node, target});
      dates.append(el('span', t(state === 'now' ? (row.ranges.length > 1 ? 'soonest' : 'ends') : 'starts')), node);
    } else dates.append(el('span', t(state === 'past' ? 'ended' : 'tba')));
    const range = el('div', [display(row.start), display(row.end)].filter(Boolean).join(' – '), 'dates');
    body.append(head, title, dates);
    if (row.ranges.length > 1) body.append(el('div', row.regions.join(' · '), 'scope-now'));
    body.append(range, regionInfo(row));
    if (row.certainty && row.certainty !== 'confirmed') body.append(el('small', t(row.certainty), 'uncertain'));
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
    function internal(item, label) {
      const jump = el('a', label, 'in-app');
      jump.href = '../?post=' + item.archiveId;
      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(item.archiveMonth)) jump.href += '&month=' + item.archiveMonth;
      links.append(jump);
    }
    if (/^\d{1,22}$/.test(row.archiveId)) {
      internal(row, t('post'));
      const related = data.banners.find(other => other.game === row.game &&
        other.name === (kind === 'equipment' ? row.character : row.gear) &&
        (other.kind === 'equipment') !== (kind === 'equipment') &&
        other.version === row.version && other.phase === row.phase &&
        other.archiveId !== row.archiveId && /^\d{1,22}$/.test(other.archiveId));
      if (related) internal(related, t('related', {name: related.name}));
    } else {
      if (row.post) links.append(source(row.post, tr('plan.source')));
      if (row.url && row.url !== row.post) {
        links.append(source(row.url, row.url.startsWith('https://x.com/') ? tr('plan.source') : t('details')));
      }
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
    $('views').hidden = kind === 'resets';
    const now = Date.now();
    clocks = [];
    boundary = Infinity;
    if (kind === 'resets') return renderResets(now);
    const rows = data.banners.filter(r => (r.kind || 'character') === kind && (game.value === 'All' || r.game === game.value) &&
      (mode !== 'watch' || saved.has(r.id))).map(row => scoped(row, now)).filter(Boolean);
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
      if (game.value !== 'All' || server.value !== 'All') {
        const all = el('button', t('clear'));
        all.onclick = () => { game.value = 'All'; serverOptions('All'); navigate(); };
        empty.append(all);
      }
      results.append(empty);
    }
    const footer = el('div', '', 'board-status');
    footer.append(el('p', t('check')));
    for (const [id, info] of Object.entries(data.sources)) {
      if (game.value !== 'All' && game.value !== id) continue;
      const parts = [games[id]];
      if (info.checked) parts.push(tr('plan.checked', {date:display(info.checked, true)}));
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
      const ids = next.banners.map(row => row.id);
      if (known) for (const id of ids) if (!known.has(id)) fresh.add(id);
      known = new Set(ids);
      try { localStorage.setItem('lk-board-ids', JSON.stringify(ids)); } catch {}
      data = next;
      serverOptions();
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
  installCardTilt(results, '.board');
  game.onchange = () => { serverOptions(); navigate(); };
  server.onchange = navigate;
  zone.onchange = () => {
    try { localStorage.setItem('lk-banner-zone', zone.value); } catch {}
    render();
  };
  document.addEventListener('lk:langchange', () => { setup(); if (data) serverOptions(); render(); });
  function checkSchedule() {
    if (!document.hidden && Date.now() - lastCheck >= 900000) load();
  }
  document.addEventListener('visibilitychange', () => { tick(); checkSchedule(); });
  window.addEventListener('pageshow', () => { tick(); checkSchedule(); });
  setInterval(checkSchedule, 900000);
  setup();
  load();
})();
