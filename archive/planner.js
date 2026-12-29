/* Shared dialog. All provider requests run in the archive job, never in the browser. */
(() => {
  const dialog = $('planner');
  const inside = $('plan-inside');
  const body = $('plan-body');
  const feedback = $('plan-feedback');
  const picker = $('plan-game');
  // Older cached site dictionaries may predate the planner.
  const fallback = {
    sources: "Sources and updates",
    post: "View in archive",
    rewards: "Rewards",
    approx: 'Approx. time',
    games: "All games",
    agenda: "Event calendar",
    codes: "Redeem codes",
    today: "Today",
    prev: "Previous month",
    next: "Next month",
    reset: "Full agenda",
    soon: "Upcoming",
    live: "Ongoing",
    past: "Ended",
    starts: "Starts",
    ends: "Ends",
    empty: "No events announced for this selection.",
    when: "Local time · {zone}",
    save: "Add to calendar (.ics)",
    source: "View announcement",
    updated: "Feed updated {date}",
    load: "Loading…",
    error: "Couldn’t load the latest data.",
    retry: "Retry",
    active: "Active",
    unknown: "Unverified",
    used: "Redeemed",
    expired: "Expired",
    find: "Search codes or rewards",
    copy: "Copy",
    done: "Copied",
    manual: "Select and copy the code manually.",
    mark: "Mark redeemed",
    undo: "Undo",
    stored: "Saved only for this session.",
    none: "No codes match these filters.",
    redeem: "Redeem",
    checked: "Checked {date}",
    expires: "Expires {date}",
    cached: "Refresh failed. Last known results shown.",
    coverage: "Official posts · Unconfirmed codes appear under Unverified.",
    status: "Code status",
    total: "{n} events",
  };
  function t(key, args = {}) {
    const id = 'plan.' + key;
    const value = tr(id, args);
    return value !== id ? value : fallback[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
  }
  const used = loadSet('lk-redeemed');
  const games = Object.keys(CHANNEL_NAMES).filter(k => k !== 'All')
    .sort((a, b) => chName(a).localeCompare(chName(b)));
  const pad = n => String(n).padStart(2, '0');
  const dayKey = d => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
  const dayDate = s => new Date(s.length === 10 ? s + 'T00:00:00' : s);
  const format = (d, opts) => d.toLocaleDateString(currentLocale(), opts);
  const label = s => format(dayDate(s), s.length === 10
    ? { dateStyle: 'medium' } : { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const monthOf = d => new Date(d.getFullYear(), d.getMonth(), 1);
  const monthLabel = d => format(d, { month: 'long', year: 'numeric' });
  const matches = row => picker.value === 'All' || row.game === picker.value;
  const keyOf = row => row.game + ':' + row.code.toUpperCase();
  let data, tab, month, selected, scope, filter, query, loadId = 0;

  function glyph(node, name, title) {
    node.replaceChildren(icon(name));
    node.setAttribute('aria-label', title);
    node.title = title;
    return node;
  }

  function action(name, title, handler) {
    return glyph(button('', handler), name, title);
  }

  function link(url, title) {
    const a = el('a');
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    const href = safeHttpsUrl(url);
    if (href) a.href = href;
    return glyph(a, 'external', title);
  }

  function postLink(row) {
    const local = /^\d+$/.test(row.archiveId) || posts.some(p => String(p.tweet_id) === row.url.split('/status/')[1]);
    const id = row.archiveId || row.url.split('/status/')[1];
    if (!local || !/^\d+$/.test(id)) return link(row.url, provider(row.url));
    const a = glyph(el('a'), 'open', t('post'));
    a.href = '?post=' + id;
    a.className = 'plan-local';
    a.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      openArchivePost(id, a, () => {
        const fallback = link(row.url, t('source'));
        fallback.prepend(el('span', t('source')));
        a.replaceWith(fallback);
        fallback.focus();
      });
    });
    return a;
  }

  function provider(url) {
    if (url.startsWith('https://www.prydwen.gg/')) return 'Prydwen';
    if (url.startsWith('https://gachafans.com/')) return 'GachaFans';
    if (url.startsWith('https://allthings.how/')) return 'All Things How';
    return t('source');
  }

  function sources(parent, events) {
    const list = el('details', '', 'plan-sources');
    list.append(el('summary', t('sources')));
    for (const info of Object.values(data.providers)) {
      if (!matches(info) || (info.kind === 'events') !== events) continue;
      const item = el('div', '', 'plan-provider');
      const name = chName(info.game) + ' · ' + provider(info.url);
      const a = link(info.url, name);
      a.prepend(el('span', name));
      item.append(a);
      if (info.checked) item.append(el('span', t('checked', { date: label(info.checked) })));
      if (info.failed) item.append(el('span', t('cached'), 'plan-warning'));
      list.append(item);
    }
    if (list.childElementCount > 1) parent.append(list);
  }

  function gameLabel(game) {
    const line = el('div', '', 'plan-game');
    line.append(channelAvatar(game), el('span', chName(game)));
    return line;
  }

  function header(game) {
    for (const key of ['events', 'codes']) {
      const b = $('plan-' + key);
      decorate(b, key === 'events' ? 'calendar' : 'codes', tr('arch.' + (key === 'events' ? 'calendar' : 'codes')));
      b.setAttribute('aria-pressed', key === tab);
    }
    glyph($('plan-close'), 'close', tr('dlg.close'));
    $('plan-heading').textContent = t(tab === 'events' ? 'agenda' : 'codes');
    picker.setAttribute('aria-label', t('games'));
    picker.replaceChildren(new Option(t('games'), 'All'), ...games.map(k => new Option(chName(k), k)));
    picker.value = game;
  }

  async function load() {
    const request = ++loadId;
    body.replaceChildren();
    feedback.textContent = t('load');
    try {
      const response = await fetch('planner.json', { cache: 'no-cache' });
      if (!response.ok) throw Error(response.status);
      const next = await response.json();
      if (!Array.isArray(next.events) || !Array.isArray(next.codes) || !next.providers) throw Error('Invalid planner');
      if (request !== loadId) return;
      data = next;
      feedback.textContent = '';
      render();
    } catch (error) {
      if (request !== loadId) return;
      console.warn('Archive planner', error);
      feedback.replaceChildren(el('span', t('error')), decorate(button('', load), 'refresh', t('retry')));
      if (data) render();
    }
  }

  function open(key) {
    tab = key;
    month = monthOf(new Date());
    selected = null;
    scope = 'agenda';
    filter = 'available';
    query = '';
    header(channel);
    openDialog(dialog);
    inside.scrollTop = 0;
    load();
  }

  function render() {
    inside.scrollTop = 0;
    if (!data) return;
    if (tab === 'events') renderEvents();
    else renderCodes();
  }

  function timing(row) {
    const start = dayDate(row.start);
    const end = dayDate(row.end);
    if (row.end.length === 10) end.setHours(23, 59, 59, 999);
    const now = Date.now();
    const state = now < start ? 'soon' : now > end ? 'past' : 'live';
    return { ...row, start, end, first: dayKey(start), last: dayKey(end), state,
      when: (row.milestone ? t('starts') + ' · ' : '') + (row.approx ? t('approx') + ' · ' : '') + label(row.start) + (row.start === row.end ? '' : ' – ' + label(row.end)) };
  }

  // A mixed range (day-only opening, exact closing) uses an all-day calendar
  // entry. The description always retains the precise time shown in the agenda.
  function exportEvent(row) {
    const utc = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    const escape = str => str.replace(/[\\,;]/g, '\\$&').replace(/\r\n?|\n/g, '\\n');
    const allDay = row.start.length === 10 || row.end.length === 10;
    const event = timing(row);
    const start = allDay ? ';VALUE=DATE:' + event.first.replaceAll('-', '') : ':' + utc(event.start);
    const source = safeHttpsUrl(row.url);
    const uid = (source ? new URL(source).pathname.split('/').pop() : row.game).replace(/[^\w.-]/g, '_');
    const link = /^\d{1,22}$/.test(row.archiveId) ? new URL('?post=' + row.archiveId, location.href).href : source;
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Licht Kreis//Archive//EN', 'BEGIN:VEVENT',
      'UID:' + uid + '-' + (allDay ? event.first : utc(event.start)) + '@licht-kreis.github.io',
      'DTSTAMP:' + utc(new Date()), 'DTSTART' + start];
    if (allDay) {
      event.end.setDate(event.end.getDate() + 1);
      lines.push('DTEND;VALUE=DATE:' + dayKey(event.end).replaceAll('-', ''));
    } else if (event.end > event.start) lines.push('DTEND:' + utc(event.end));
    lines.push('SUMMARY:' + escape(chName(row.game) + ' · ' + row.title),
      'DESCRIPTION:' + escape(event.when), ...(link ? ['URL:' + escape(link)] : []), 'END:VEVENT', 'END:VCALENDAR');
    const encoder = new TextEncoder();
    const content = lines.map(line => {
      let size = 0, out = '';
      for (const c of line) {
        const n = encoder.encode(c).length;
        if (size + n > 75) { out += '\r\n '; size = 1; }
        size += n;
        out += c;
      }
      return out;
    }).join('\r\n') + '\r\n';
    const a = el('a');
    a.href = URL.createObjectURL(new Blob([content], { type: 'text/calendar;charset=utf-8' }));
    a.download = row.game + '-' + event.first + '.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 15000);
  }

  function renderEvents(focus) {
    const rows = data.events.filter(matches).map(row => ({ ...timing(row), raw: row }));
    const layout = el('div', '', 'plan-layout');
    const side = el('div', '', 'plan-side');
    const nav = el('div', '', 'plan-nav');
    function move(n) {
      month = new Date(month.getFullYear(), month.getMonth() + n, 1);
      selected = null;
      scope = 'month';
      renderEvents(n < 0 ? '.plan-nav button:first-of-type' : '.plan-nav button:last-of-type');
    }
    nav.append(el('strong', monthLabel(month)), action('prev', t('prev'), () => move(-1)),
      action('next', t('next'), () => move(1)));
    const grid = el('div', '', 'plan-grid');
    const today = dayKey(new Date());
    const y = month.getFullYear(), m = month.getMonth();
    const last = dayKey(new Date(y, m + 1, 0));
    const first = dayKey(month);
    const weekdays = new Intl.DateTimeFormat(currentLocale(), { weekday: 'short' });
    for (let i = 0; i < 7; i++) grid.append(el('span', weekdays.format(new Date(2024, 0, 1 + i))));
    function select(key) {
      selected = key;
      month = monthOf(dayDate(key));
      scope = 'day';
      renderEvents('[data-day="' + key + '"]');
    }
    const offset = (month.getDay() + 6) % 7;
    const cells = Math.ceil((offset + Number(last.slice(-2))) / 7) * 7;
    for (let i = 0; i < cells; i++) {
      const d = new Date(y, m, i - offset + 1);
      const key = dayKey(d);
      const scheduled = rows.filter(r => r.first <= key && r.last >= key);
      const b = button(String(d.getDate()), () => select(key));
      b.dataset.day = key;
      b.classList.toggle('outside', d.getMonth() !== m);
      b.setAttribute('aria-pressed', key === selected);
      b.tabIndex = key === (selected || (today >= first && today <= last ? today : first)) ? 0 : -1;
      if (key === today) b.setAttribute('aria-current', 'date');
      b.setAttribute('aria-label', format(d, { dateStyle: 'full' }) + ' · ' + t('total', { n: scheduled.length }));
      const marks = el('span', '', 'plan-dots');
      if (scheduled.some(r => r.first === key)) marks.append(el('i', '', 'start-dot'));
      if (scheduled.some(r => r.last === key && r.first !== key)) marks.append(el('i', '', 'end-dot'));
      b.append(marks);
      grid.append(b);
    }
    const tools = el('div', '', 'plan-tools');
    const reset = button(t('reset'), () => {
      scope = 'agenda';
      selected = null;
      month = monthOf(new Date());
      renderEvents('.plan-tools button:last-child');
    });
    reset.setAttribute('aria-pressed', scope === 'agenda');
    tools.append(button(t('today'), () => select(dayKey(new Date()))), reset);
    const legend = el('div', '', 'plan-legend');
    legend.append(el('i', '', 'start-dot'), el('span', t('starts')), el('i', '', 'end-dot'), el('span', t('ends')));
    side.append(nav, grid, legend, tools,
      el('div', t('when', { zone: Intl.DateTimeFormat().resolvedOptions().timeZone }), 'plan-note'));
    grid.addEventListener('keydown', e => {
      const shift = { ArrowUp: -7, ArrowDown: 7, ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!shift || !e.target.dataset.day) return;
      e.preventDefault();
      const next = dayDate(e.target.dataset.day);
      next.setDate(next.getDate() + shift);
      select(dayKey(next));
    });
    const range = scope === 'day' ? [selected, selected] : [first, last];
    const list = rows.filter(r => scope === 'agenda' ? r.state !== 'past' :
      r.first <= range[1] && r.last >= range[0]);
    const agenda = el('div', '', 'plan-list');
    agenda.setAttribute('aria-live', 'polite');
    if (scope !== 'agenda') agenda.append(el('h3', selected ?
      format(dayDate(selected), { dateStyle: 'long' }) : monthLabel(month), 'plan-date'));
    if (!list.length) agenda.append(el('p', t('empty'), 'plan-empty'));
    for (const state of ['soon', 'live', 'past']) {
      const group = list.filter(r => r.state === state);
      if (!group.length) continue;
      group.sort((a, b) => state === 'soon' ? a.start - b.start : state === 'live' ? a.end - b.end : b.end - a.end);
      const heading = el('h3', t(state), 'plan-group ' + state);
      heading.append(el('span', String(group.length)));
      agenda.append(heading);
      for (const r of group) {
        const card = el('div', '', 'plan-event ' + state);
        const date = state === 'soon' ? r.start : r.end;
        const badge = el('div', '', 'plan-badge');
        badge.append(el('span', format(date, { month: 'short' })), el('strong', pad(date.getDate())));
        const info = el('div', '', 'plan-info');
        info.append(gameLabel(r.game), el('h4', r.title), el('div', r.when, 'plan-when'));
        const actions = el('div', '', 'plan-actions');
        if (state !== 'past') actions.append(action('calendar', t('save'), () => exportEvent(r.raw)));
        const view = postLink(r);
        view.prepend(el('span', view.title));
        info.append(view);
        card.append(badge, info, actions);
        agenda.append(card);
      }
    }
    if (data.updated) agenda.append(el('div', t('updated', { date: label(data.updated) }), 'plan-note'));
    const note = el('div', '', 'plan-note');
    sources(note, true);
    agenda.append(note);
    layout.append(side, agenda);
    body.replaceChildren(layout);
    if (focus) body.querySelector(focus)?.focus({ preventScroll: true });
  }

  function status(row) {
    if (row.expires) {
      const until = dayDate(row.expires);
      if (row.expires.length === 10) until.setHours(23, 59, 59, 999);
      if (until < new Date()) return 'expired';
    }
    if (row.status === 'active' && !(Date.now() - dayDate(row.checked) <= 72 * 3600000)) return 'unknown';
    return row.status;
  }

  async function copy(row, b, text) {
    try {
      await navigator.clipboard.writeText(row.code);
      decorate(b, 'read', t('done'));
      setTimeout(() => decorate(b, 'copy', t('copy')), 1800);
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(text);
      text.title = t('manual');
      feedback.textContent = t('manual');
    }
  }

  function codeCard(row, refresh) {
    const state = status(row);
    const key = keyOf(row);
    const card = el('div', '', 'plan-code ' + state);
    const line = gameLabel(row.game);
    line.append(el('span', t(state), 'plan-status'));
    const code = el('code', row.code);
    const meta = el('div', '', 'plan-meta');
    const source = postLink(row);
    source.prepend(el('span', source.title));
    meta.append(source);
    if (row.expires) meta.append(el('span', t('expires', { date: label(row.expires) })));
    else if (row.checked) meta.append(el('span', t('checked', { date: label(row.checked) })));
    card.append(line, code);
    if (row.reward) {
      const rewards = el('ul', '', 'plan-reward');
      rewards.setAttribute('aria-label', t('rewards'));
      for (const part of row.reward.split(/\s+·\s+|(?<=\d)\s+(?=[A-Z][^×]*×)/)) {
        rewards.append(el('li', part));
      }
      card.append(rewards);
    }
    card.append(meta);
    const controls = el('div', '', 'plan-actions');
    if (state !== 'expired') {
      const copyButton = decorate(button('', () => copy(row, copyButton, code)), 'copy', t('copy'));
      controls.append(copyButton);
      if (row.game === 'SilverPalace') {
        const redeem = link('https://silverpalace.elementagames.com/special/gift/', t('redeem'));
        redeem.prepend(el('span', t('redeem')));
        controls.append(redeem);
      }
    }
    if (state !== 'expired' || used.has(key)) {
      const mark = decorate(button('', () => {
        if (used.has(key)) used.delete(key);
        else used.add(key);
        try { localStorage.setItem('lk-redeemed', JSON.stringify([...used])); }
        catch { feedback.textContent = t('stored'); }
        refresh();
        body.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
      }), used.has(key) ? 'refresh' : 'read', t(used.has(key) ? 'undo' : 'mark'));
      controls.append(mark);
    }
    if (controls.childElementCount) card.append(controls);
    return card;
  }

  function renderCodes() {
    const tools = el('div', '', 'plan-search');
    const search = el('input');
    search.type = 'search';
    search.value = query;
    search.placeholder = t('find');
    search.setAttribute('aria-label', t('find'));
    const filters = el('div', '', 'plan-filters');
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', t('status'));
    tools.append(filters, search);
    const cards = el('div', '', 'plan-cards');
    const note = el('div', t('coverage'), 'plan-note');
    function refresh() {
      const rows = data.codes.filter(matches).filter(r =>
        [r.code, r.reward, chName(r.game)].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
      const groups = {
        available: rows.filter(r => !used.has(keyOf(r)) && status(r) === 'active'),
        unknown: rows.filter(r => !used.has(keyOf(r)) && status(r) === 'unknown'),
        used: rows.filter(r => used.has(keyOf(r))),
        expired: rows.filter(r => status(r) === 'expired'),
      };
      filters.replaceChildren();
      for (const [key, list] of Object.entries(groups)) {
        const b = button(t(key === 'available' ? 'active' : key), () => {
          filter = key;
          refresh();
          filters.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
        });
        b.append(el('span', String(list.length)));
        b.setAttribute('aria-pressed', key === filter);
        filters.append(b);
      }
      cards.replaceChildren(...groups[filter].map(r => codeCard(r, refresh)));
      if (!cards.childElementCount) cards.append(el('p', t('none'), 'plan-empty'));
    }
    search.oninput = () => { query = search.value; refresh(); };
    body.replaceChildren(tools, cards, note);
    sources(note, false);
    refresh();
  }

  function openLinkedPanel() {
    const target = location.hash.slice(1);
    if (target !== 'calendar' && target !== 'codes') return;
    open(target === 'calendar' ? 'events' : 'codes');
    history.replaceState(null, '', location.pathname + location.search);
  }
  window.addEventListener('hashchange', openLinkedPanel);
  openLinkedPanel();
  $('calendar').onclick = () => open('events');
  $('codes').onclick = () => open('codes');
  $('plan-close').onclick = () => closeDialog(dialog);
  for (const key of ['events', 'codes']) {
    $('plan-' + key).onclick = () => {
      tab = key;
      header(picker.value);
      render();
    };
  }
  picker.onchange = () => {
    filter = 'available';
    query = '';
    selected = null;
    scope = 'agenda';
    month = monthOf(new Date());
    render();
  };
  document.addEventListener('lk:langchange', () => {
    if (dialog.open) {
      header(picker.value);
      render();
    }
  });
})();
