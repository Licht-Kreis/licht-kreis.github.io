/* Licht Kreis — Intelligence Archive Reader v4.0 */

const $ = (id) => document.getElementById(id);
const tr = (key, vars) => (window.LK_I18N ? window.LK_I18N.t(key, vars) : key);
const chName = (key) => (key === 'All' ? tr('arch.allChannel') : (CHANNEL_NAMES[key] || key));
const currentLocale = () => (window.LK_I18N ? window.LK_I18N.getLang() : undefined);

const CHANNEL_NAMES = {
  All: 'All',
  Ananta: 'Ananta',
  BurnNorBlaze: 'Burn Nor Blaze',
  Miresi: 'Miresi: Invisible Future',
  MyriaSands: 'MyriaSands',
  NTE: 'Neverness to Everness',
  ReCadence: 'Rewinding Cadence',
  SilverPalace: 'Silver Palace',
};

const HLS_SRC = 'https://cdn.jsdelivr.net/npm/hls.js@1.6.15/dist/hls.min.js';
const HLS_SRI = 'sha384-iZBI1/lW9u8FcBjxuQ8nPTsU7TXhZNtzkV8H3gQHSTgz+VYQoKWqGlBHqhO84alJ';
const THUMB_RE = /\/(amplify_video_thumb|ext_tw_video_thumb|tweet_video_thumb)\//;
const VIDEO_RE = /\.m3u8(?:[?#]|$)/i;

const GLYPHS = {
  all: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
  masonry: '<rect x="3" y="3" width="7" height="12"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="19" width="7" height="2"/><rect x="14" y="14" width="7" height="7"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="2"/><path d="m3 18 6-6 4 4 3-3 5 5"/>',
  video: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m10 8 6 4-6 4z"/>',
  poll: '<path d="M4 20V12m8 8V4m8 16V8"/>',
  text: '<path d="M4 5h16M4 10h16M4 15h12M4 20h8"/>',
  saved: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  unread: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>',
  refresh: '<path d="M20 7a9 9 0 1 0 1 9M20 3v5h-5"/>',
  health: '<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  prev: '<path d="m15 5-7 7 7 7"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  new: '<path d="M5 4v16m-3-3 3 3 3-3M12 5h9M12 11h6M12 17h3"/>',
  old: '<path d="M5 20V4M2 7l3-3 3 3M12 5h3M12 11h6M12 17h9"/>',
  open: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  external: '<path d="M13 3h8v8m0-8L10 14M10 5H3v16h16v-7"/>',
  read: '<path d="m4 12 5 5L20 6"/>',
  channel: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10 6-4M9 14l6 4"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
  fullscreen: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  codes: '<path d="M20.59 13.41 11 3H4v7l9.59 9.59a2 2 0 0 0 2.82 0l4.18-4.18a2 2 0 0 0 0-2.82Z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
  bellOff: '<path d="M13.73 21a2 2 0 0 1-3.46 0"/><path d="M18.63 13A17.89 17.89 0 0 1 18 8"/><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"/><path d="M18 8a6 6 0 0 0-9.33-5"/><path d="m2 2 20 20"/>',
};

let kind = 'all';
let channel = 'All';
let savedOnly = false;
let unreadOnly = false;
let posts = [];
let list = [];
let snapshot = {};
let shown = 0;
let busy = false;
let restored = false;
let refreshing = false;
let loadedMonths = new Set();
let searchTimer = null;
let lastTriggerCard = null;
let lightItems = [];
let lightIndex = 0;
let lightPost = null;
let hlsPromise = null;
const players = new Map();

function loadSet(key) {
  try {
    return new Set(JSON.parse(localStorage.getItem(key) || '[]'));
  } catch {
    return new Set();
  }
}

const saved = loadSet('lk-saved');
const read = loadSet('lk-read');

function persist() {
  try {
    localStorage.setItem('lk-saved', JSON.stringify([...saved]));
    localStorage.setItem('lk-read', JSON.stringify([...read]));
  } catch {
    /* ignore storage quota errors */
  }
}

/* ---------- Feed Notifications & Background Polling ---------- */

const NOTIFY_KEY = 'lk-notify';
const SEEN_KEY = 'lk-notify-seen';
const POLL_INTERVAL_MS = 5 * 60 * 1000;
const SEEN_CAP = 300;

let notifyEnabled = (() => {
  try {
    return localStorage.getItem(NOTIFY_KEY) === '1';
  } catch {
    return false;
  }
})();
const notifySeen = loadSet(SEEN_KEY);
let notifyTimer = null;
let toastTimer = null;
let lastPollAt = 0;

function persistSeen() {
  try {
    const trimmed = [...notifySeen].slice(-SEEN_CAP);
    localStorage.setItem(SEEN_KEY, JSON.stringify(trimmed));
  } catch {
    /* ignore storage quota errors */
  }
}

function seedSeen(items) {
  let added = false;
  for (const p of items) {
    if (p?.id && !notifySeen.has(p.id)) {
      notifySeen.add(p.id);
      added = true;
    }
  }
  if (added) persistSeen();
}

function showToast(message, { actionLabel, onAction, duration = 7000 } = {}) {
  const host = $('toast');
  if (!host) return;
  clearTimeout(toastTimer);
  host.replaceChildren();
  host.append(el('span', message, 'toast-message'));
  if (actionLabel && typeof onAction === 'function') {
    const act = el('button', actionLabel, 'toast-action');
    act.type = 'button';
    act.onclick = () => {
      host.hidden = true;
      onAction();
    };
    host.append(act);
  }
  const dismiss = el('button', '×', 'toast-close');
  dismiss.type = 'button';
  dismiss.setAttribute('aria-label', tr('toast.dismiss'));
  dismiss.onclick = () => {
    clearTimeout(toastTimer);
    host.hidden = true;
  };
  host.append(dismiss);
  host.hidden = false;
  if (duration > 0) {
    toastTimer = setTimeout(() => {
      host.hidden = true;
    }, duration);
  }
}

function plainSnippet(raw) {
  return String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 140);
}

function sendBrowserNotification(newPosts, data) {
  if (!notifyEnabled || !('Notification' in window) || Notification.permission !== 'granted') return;
  const first = newPosts[0];
  const channelsMeta = data?.channels || snapshot?.channels || {};
  try {
    if (newPosts.length === 1) {
      const labelCh = chName(first.channel) || 'Intelligence Archive';
      const iconUrl = safeHttpsUrl(channelsMeta[first.channel]?.avatar) || '../branding/licht-kreis-mark.svg';
      const n = new Notification(labelCh, {
        body: plainSnippet(first.text || first.title) || tr('toast.newPostBody'),
        icon: iconUrl,
        tag: first.id,
      });
      n.onclick = () => {
        window.focus();
        n.close();
        const found = posts.find((p) => p.id === first.id);
        if (found && typeof openDetails === 'function') {
          openDetails(found);
        } else {
          refresh();
        }
      };
    } else {
      const names = [...new Set(newPosts.map((p) => CHANNEL_NAMES[p.channel] || p.channel))].join(', ');
      const n = new Notification(tr('toast.newBatchTitle', { count: newPosts.length }), {
        body: names || tr('toast.newBatchBody'),
        icon: '../branding/licht-kreis-mark.svg',
        tag: 'lk-archive-batch',
      });
      n.onclick = () => {
        window.focus();
        n.close();
        refresh();
      };
    }
  } catch {
    /* ignore browsers restricting Notification constructor */
  }
}

function updateNotifyButton() {
  const btn = $('notify');
  if (!btn) return;
  const hasApi = 'Notification' in window;
  const denied = hasApi && Notification.permission === 'denied';
  const active = notifyEnabled && !denied;
  btn.classList.toggle('active', active);
  btn.setAttribute('aria-pressed', String(active));
  if (denied) {
    btn.title = tr('arch.alertsBlockedTitle');
    decorate(btn, 'bellOff', tr('arch.alertsBlocked'));
  } else if (active) {
    btn.title = tr('arch.alertsOnTitle');
    decorate(btn, 'bell', tr('arch.alertsOn'));
  } else {
    btn.title = tr('arch.alertsTitle');
    decorate(btn, 'bellOff', tr('arch.alerts'));
  }
}

function handleNewPostsCheck(incoming, data, { fromPoll = false } = {}) {
  if (!incoming?.length) return;
  if (!notifySeen.size) {
    seedSeen(incoming);
    return;
  }
  const fresh = incoming.filter((p) => p?.id && !notifySeen.has(p.id));
  if (!fresh.length) return;
  seedSeen(incoming);
  if (!notifyEnabled) return;

  sendBrowserNotification(fresh, data);
  const label =
    fresh.length === 1
      ? tr('toast.newOne', { channel: chName(fresh[0].channel) })
      : tr('toast.newMany', { count: fresh.length });
  if (fromPoll) {
    showToast(label, { actionLabel: tr('toast.load'), onAction: refresh, duration: 15000 });
  } else {
    showToast(label, { duration: 6000 });
  }
}

async function checkForNewPosts() {
  if (!notifyEnabled) return;
  lastPollAt = Date.now();
  try {
    const res = await fetch(`feeds.json?${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    handleNewPostsCheck(data.posts || [], data, { fromPoll: true });
  } catch {
    /* ignore transient polling failures */
  }
}

function startNotifyPolling() {
  stopNotifyPolling();
  if (!notifyEnabled) return;
  notifyTimer = setInterval(checkForNewPosts, POLL_INTERVAL_MS);
}

function stopNotifyPolling() {
  if (notifyTimer !== null) {
    clearInterval(notifyTimer);
    notifyTimer = null;
  }
}

async function toggleNotifications() {
  if (notifyEnabled) {
    notifyEnabled = false;
    try { localStorage.setItem(NOTIFY_KEY, '0'); } catch { /* ignore */ }
    stopNotifyPolling();
    updateNotifyButton();
    showToast(tr('toast.paused'), { duration: 3500 });
    return;
  }

  if ('Notification' in window) {
    if (Notification.permission === 'denied') {
      updateNotifyButton();
      showToast(tr('toast.blocked'), { duration: 7000 });
      return;
    }
    if (Notification.permission === 'default') {
      try {
        const result = await Notification.requestPermission();
        if (result !== 'granted') {
          updateNotifyButton();
          showToast(tr('toast.declined'), { duration: 5000 });
          return;
        }
      } catch {
        /* fall through to in-page alerts */
      }
    }
  }

  notifyEnabled = true;
  try { localStorage.setItem(NOTIFY_KEY, '1'); } catch { /* ignore */ }
  if (!notifySeen.size && posts.length) seedSeen(posts);
  lastPollAt = Date.now();
  startNotifyPolling();
  updateNotifyButton();
  showToast(tr('toast.enabled'), { duration: 4500 });
}

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function safeHttpsUrl(raw) {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

function button(label, onClick) {
  const btn = el('button', label);
  btn.type = 'button';
  btn.onclick = onClick;
  return btn;
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.7');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('ui-icon');
  svg.innerHTML = GLYPHS[name] || GLYPHS.channel;
  return svg;
}

function decorate(btn, glyph, label) {
  btn.replaceChildren(icon(glyph), el('span', label));
  if (btn.parentElement?.classList.contains('toolbar') && btn.id !== 'notify') btn.title = label;
  return btn;
}

function reducedMotion() {
  return document.documentElement.dataset.still === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/* ---------- Precomputed post metadata ---------- */

function parseMediaItems(obj) {
  return (obj.media || [])
    .filter((m) => {
      const href = safeHttpsUrl(m.url);
      return href && new URL(href).pathname !== '/';
    })
    .map((m) =>
      m.type === 'image' && THUMB_RE.test(m.url)
        ? { ...m, type: 'video-thumbnail' }
        : m
    );
}

function parsePoll(obj) {
  const text = obj.text || '';
  if (!/\bPoll\b/.test(text)) return [];
  return [...text.matchAll(/^[ \t]*(\d+(?:\.\d+)?)%[ \t]*—[ \t]*([^\r\n]*)$/gm)]
    .map((m) => ({ percent: Number(m[1]), label: m[2].trim() }))
    .filter((opt) => opt.label && opt.percent <= 100);
}

function findArticle(obj) {
  return (obj.links || []).find((l) => safeHttpsUrl(l.url) && /\/i\/article\//.test(l.url)) || null;
}

function preprocessPost(post) {
  const mediaItems = parseMediaItems(post);
  const pollOptions = parsePoll(post);
  const quotes = (post.quotes || []).map((q) => ({
    ...q,
    _media: parseMediaItems(q),
    _poll: parsePoll(q),
    _article: findArticle(q),
  }));
  post._media = mediaItems;
  post._poll = pollOptions;
  post._article = findArticle(post);
  post._quotes = quotes;
  post._previews = mediaItems.length ? mediaItems : quotes.flatMap(q => q._media);
  post._hasImage = post._previews.some((m) => m.type === 'image');
  post._hasVideo = post._previews.some((m) => m.type.startsWith('video'));
  post._hasPoll = pollOptions.length > 0 || quotes.some(q => q._poll.length);
  post._timestamp = Date.parse(post.date) || 0;
  post._search = [
    post.title,
    post.text,
    post.author,
    CHANNEL_NAMES[post.channel],
    ...quotes.map((q) => q.text),
    ...(post.links || []).map((l) => `${l.label} ${l.url}`),
  ]
    .join(' ')
    .toLowerCase();
  return post;
}

function displayText(obj) {
  const text = obj.text || obj.title || '';
  const pollOptions = obj._poll || parsePoll(obj);
  if (!pollOptions.length) return text;
  return text
    .replace(
      /^[ \t]*Poll[ \t]*$[\r\n]*|^[ \t]*\d+(?:\.\d+)?%[ \t]*—[^\r\n]*$[\r\n]*|^[ \t]*[\d,]+ votes[^\r\n]*$/gm,
      ''
    )
    .trim();
}

/* ---------- URL query state sync ---------- */

function readUrlState() {
  const params = new URLSearchParams(location.search);
  const ch = params.get('channel');
  if (ch && Object.hasOwn(CHANNEL_NAMES, ch)) channel = ch;
  const k = params.get('kind');
  if (['all', 'image', 'video', 'poll', 'text'].includes(k)) kind = k;
  const s = params.get('sort');
  if (s === 'new' || s === 'old') $('sort').value = s;
  const v = params.get('view');
  if (v === 'masonry' || v === 'square') $('view').value = v;
  const q = params.get('q');
  if (q) $('search').value = q;
  if (params.get('saved') === '1') savedOnly = true;
  if (params.get('unread') === '1') unreadOnly = true;
}

function syncUrlState() {
  const params = new URLSearchParams();
  if (channel !== 'All') params.set('channel', channel);
  if (kind !== 'all') params.set('kind', kind);
  const q = $('search').value.trim();
  if (q) params.set('q', q);
  if (savedOnly) params.set('saved', '1');
  if (unreadOnly) params.set('unread', '1');
  if ($('sort').value !== 'new') params.set('sort', $('sort').value);
  if ($('view').value !== 'masonry') params.set('view', $('view').value);
  const qs = params.toString();
  const next = qs ? `${location.pathname}?${qs}` : location.pathname;
  history.replaceState(null, '', next);
}

/* ---------- Media & dialogs ---------- */

function channelAvatar(key) {
  const href =
    safeHttpsUrl(snapshot.channels?.[key]?.avatar) ||
    safeHttpsUrl(posts.find((p) => p.channel === key && safeHttpsUrl(p.avatar))?.avatar);
  if (key === 'All' || !href) return icon(key === 'All' ? 'all' : 'channel');
  const img = el('img');
  img.className = 'channel-avatar';
  img.alt = '';
  img.onerror = () => img.replaceWith(icon('channel'));
  img.src = href;
  return img;
}

function renderMediaElement(item, preview = false) {
  const isVideo = item.type === 'video';
  if (preview && isVideo && !safeHttpsUrl(item.poster)) {
    return el('div', tr('dlg.videoPlaceholder'), 'media-placeholder');
  }
  const node = el(isVideo && !preview ? 'video' : 'img');
  node.src = isVideo && preview ? safeHttpsUrl(item.poster) : safeHttpsUrl(item.url);
  if (isVideo && !preview) {
    node.controls = true;
    node.playsInline = true;
    node.preload = 'metadata';
    if (safeHttpsUrl(item.poster)) node.poster = safeHttpsUrl(item.poster);
  } else {
    node.loading = 'lazy';
    node.alt = 'Transmission media';
    node.onerror = () => {
      const fallback = el(
        'div',
        isVideo ? '▶ Video preview unavailable' : 'Image unavailable',
        'media-placeholder'
      );
      node.replaceWith(fallback);
    };
  }
  return node;
}

function cleanupMedia(root) {
  for (const v of root.querySelectorAll('video')) {
    v.pause();
    players.get(v)?.destroy();
    players.delete(v);
    v.removeAttribute('src');
    v.load();
  }
}

function openDialog(dialog) {
  dialog.classList.remove('closing');
  dialog.showModal();
  dialog.scrollTop = 0;
  document.dispatchEvent(new Event('lk:dialog'));
}

function closeDialog(dialog) {
  if (!dialog.open || dialog.classList.contains('closing')) return;
  dialog.classList.add('closing');
  cleanupMedia(dialog);
  setTimeout(() => {
    dialog.close();
    document.dispatchEvent(new Event('lk:dialog'));
    dialog.classList.remove('closing');
  }, reducedMotion() ? 0 : 220);
}

function wireDialog(dialog) {
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    closeDialog(dialog);
  });
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
        closeDialog(dialog);
      }
    }
  });
}

function loadHlsLibrary() {
  if (window.Hls) return Promise.resolve(window.Hls);
  return (hlsPromise ||= new Promise((resolve, reject) => {
    const script = el('script');
    script.src = HLS_SRC;
    script.integrity = HLS_SRI;
    script.crossOrigin = 'anonymous';
    script.onload = () => (window.Hls ? resolve(window.Hls) : reject(Error('HLS unavailable')));
    script.onerror = () => reject(Error('HLS library could not load'));
    document.head.append(script);
  }).catch((err) => {
    hlsPromise = null;
    throw err;
  }));
}

function originalLink(post) {
  const a = decorate(el('a', '', 'action-link'), 'external', tr('dlg.original'));
  a.href = safeHttpsUrl(post.link) || '#';
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}

function videoPanel(item, post) {
  const wrap = el('div', '', 'video-panel');
  const video = el('video');
  const statusEl = el('p', tr('dlg.loadingVideo'), 'meta');
  video.controls = true;
  video.playsInline = true;
  video.preload = 'metadata';
  if (safeHttpsUrl(item.poster)) video.poster = safeHttpsUrl(item.poster);

  const source = el('a', tr('dlg.openVideoSource'));
  source.href = safeHttpsUrl(item.url);
  source.target = '_blank';
  source.rel = 'noopener noreferrer';

  const fail = (msg) => {
    statusEl.textContent = tr('dlg.videoUnavailable', { msg });
  };
  video.addEventListener('loadedmetadata', () => {
    statusEl.textContent = '';
  });
  video.addEventListener('error', () => fail(`Playback error ${video.error?.code || ''}`));

  wrap.append(video, statusEl, source, originalLink(post));

  if (document.pictureInPictureEnabled && video.requestPictureInPicture) {
    const pip = button(tr('dlg.pip'), async () => {
      try {
        if (document.pictureInPictureElement) await document.exitPictureInPicture();
        else await video.requestPictureInPicture();
      } catch {
        statusEl.textContent = tr('dlg.pipUnavailable');
      }
    });
    wrap.append(decorate(pip, 'video', tr('dlg.pip')));
  }

  const href = safeHttpsUrl(item.url);
  if (VIDEO_RE.test(href) && !video.canPlayType('application/vnd.apple.mpegurl')) {
    loadHlsLibrary()
      .then((Hls) => {
        if (!video.isConnected || video.closest('dialog.closing')) return;
        if (!Hls.isSupported()) throw Error('HLS not supported');
        const hls = new Hls();
        players.set(video, hls);
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (data.fatal) {
            fail(`HLS ${data.details}`);
            hls.destroy();
            players.delete(video);
          }
        });
        hls.loadSource(href);
        hls.attachMedia(video);
      })
      .catch((err) => fail(err.message));
  } else {
    video.src = href;
  }

  return wrap;
}

/* ---------- Lightbox ---------- */

function renderFilmstrip() {
  const strip = $('filmstrip');
  strip.replaceChildren();
  strip.hidden = lightItems.length < 2;
  for (const [i, m] of lightItems.entries()) {
    const thumb = button('', () => {
      lightIndex = i;
      renderLightbox();
    });
    thumb.className = 'film-thumb';
    thumb.setAttribute('aria-label', tr('dlg.viewAttachment', { index: i + 1 }));
    thumb.setAttribute('aria-current', String(i === lightIndex));
    thumb.append(renderMediaElement(m, true));
    if (m.type.startsWith('video')) thumb.append(el('span', '▶', 'film-play'));
    strip.append(thumb);
  }
  const active = strip.children[lightIndex];
  if (active) {
    strip.scrollLeft = active.offsetLeft - strip.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
  }
}

function renderLightbox() {
  const stage = $('light-stage');
  cleanupMedia(stage);
  stage.replaceChildren();
  const item = lightItems[lightIndex];
  if (item.type === 'video') {
    stage.append(videoPanel(item, lightPost));
  } else {
    const img = renderMediaElement(item);
    img.loading = 'eager';
    stage.append(img);
    if (item.type === 'video-thumbnail') stage.append(originalLink(lightPost));
  }
  $('light-count').textContent = `${lightIndex + 1} / ${lightItems.length}`;
  $('light-prev').disabled = $('light-next').disabled = lightItems.length < 2;
  renderFilmstrip();
}

function moveLightbox(delta) {
  lightIndex = (lightIndex + delta + lightItems.length) % lightItems.length;
  renderLightbox();
}

function openLightbox(items, index, post) {
  lightItems = items;
  lightIndex = index;
  lightPost = post;
  openDialog($('lightbox'));
  renderLightbox();
}

/* ---------- Rendering cards & details ---------- */

function renderLinks(obj) {
  const wrap = el('div', '', 'transmission-links');
  for (const link of obj.links || []) {
    const href = safeHttpsUrl(link.url);
    const label = (link.label || '').trim();
    if (!href || !label || label === 'Video') continue;
    const a = el('a', label);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    wrap.append(a);
  }
  return wrap;
}

function renderRichPanels(obj) {
  const wrap = el('div');
  const options = obj._poll || parsePoll(obj);
  if (options.length) {
    const panel = el('section', '', 'rich-panel');
    panel.append(el('h3', tr('dlg.pollResults')));
    for (const opt of options) {
      const row = el('div', '', 'poll-row');
      row.append(el('span', opt.label), el('strong', `${opt.percent}%`));
      const track = el('div', '', 'poll-track');
      const fill = el('div');
      fill.style.width = `${opt.percent}%`;
      track.append(fill);
      panel.append(row, track);
    }
    const votes = (obj.text || '').match(/[\d,]+ votes[^\n]*/);
    if (votes) panel.append(el('p', votes[0], 'meta'));
    wrap.append(panel);
  }
  const art = obj._article || findArticle(obj);
  if (art) {
    const panel = el('a', '', 'rich-panel article-preview');
    panel.href = safeHttpsUrl(art.url);
    panel.target = '_blank';
    panel.rel = 'noopener noreferrer';
    panel.append(
      el('span', tr('dlg.articleSource'), 'source'),
      el('strong', art.label.trim() || 'Read article')
    );
    wrap.append(panel);
  }
  return wrap;
}

function authorLine(post) {
  const wrap = el('div', '', 'author-line');
  const avatar = safeHttpsUrl(post.avatar) || safeHttpsUrl(snapshot.channels?.[post.channel]?.avatar);
  if (avatar) {
    const img = el('img');
    img.src = avatar;
    img.alt = '';
    img.loading = 'lazy';
    img.onerror = () => img.remove();
    wrap.append(img);
  }
  const text = el('div');
  text.append(el('div', CHANNEL_NAMES[post.channel] || post.channel, 'source'));
  if (post.author) text.append(el('div', post.author, 'meta'));
  wrap.append(text);
  return wrap;
}

function renderGalleryGrid(items, post) {
  const grid = el('div', '', 'attachment-grid');
  for (const [i, m] of items.entries()) {
    const btn = button('', () => openLightbox(items, i, post));
    btn.className = 'attachment';
    btn.setAttribute('aria-label', tr('dlg.openMedia', { type: tr(m.type.startsWith('video') ? 'dlg.typeVideo' : 'dlg.typeImage'), index: i + 1 }));
    btn.append(renderMediaElement(m, true));
    if (m.type.startsWith('video')) btn.append(el('span', '▶', 'play-mark'));
    grid.append(btn);
  }
  return grid;
}

function shareLinks(post) {
  const href = safeHttpsUrl(post.link);
  if (!href) return [];
  const match = new URL(href).pathname.match(/\/([A-Za-z0-9_]+)\/status\/(\d+)/);
  if (!match) return [];
  const path = `${match[1]}/status/${match[2]}`;
  const provider = safeHttpsUrl(post.rss_provider);
  const nitter = provider ? new URL(path, provider).href : href;
  return [
    ['Original X.com', `https://x.com/${path}`],
    ['FxTwitter', `https://fxtwitter.com/${path}`],
    ['Nitter source', nitter],
  ];
}

function shareButton(post) {
  return decorate(
    button(tr('dlg.share'), () => {
      const container = $('share-content');
      container.replaceChildren();
      $('share-status').textContent = '';
      for (const [label, link] of shareLinks(post)) {
        const row = el('div', '', 'share-row');
        const input = el('input');
        input.value = link;
        input.readOnly = true;
        input.setAttribute('aria-label', tr('share.linkAria', { label }));
        const copy = decorate(
          button(tr('dlg.copy'), async () => {
            try {
              await navigator.clipboard.writeText(link);
              $('share-status').textContent = tr('share.copied', { label });
            } catch {
              input.focus();
              input.select();
              $('share-status').textContent = tr('share.manual');
            }
          }),
          'copy',
          tr('dlg.copy')
        );
        row.append(el('strong', label), input, copy);
        container.append(row);
      }
      if (!container.children.length) {
        container.append(el('p', tr('share.none')));
      }
      openDialog($('share-dialog'));
    }),
    'share',
    tr('dlg.share')
  );
}

function markCardState(cardEl, post) {
  const isRead = read.has(post.id);
  cardEl.classList.toggle('is-read', isRead);
  const badge = cardEl.querySelector('.read-state');
  if (badge) decorate(badge, isRead ? 'read' : 'unread', tr(isRead ? 'arch.read' : 'arch.unread'));
}

function openDetails(post, triggerEl = null) {
  if ($('detail').open) return;
  lastTriggerCard = triggerEl;
  read.add(post.id);
  persist();
  updateCounts();
  for (const cardEl of $('gallery').querySelectorAll('article')) {
    if (cardEl.dataset.postId === post.id) markCardState(cardEl, post);
  }
  const content = $('content');
  $('detail-author').replaceChildren(authorLine(post));
  recordInteraction(post);
  const heading = el('h2', tr('dlg.transmission'));
  heading.id = 'detail-title';
  content.replaceChildren(heading, el('p', displayText(post)));

  if (post._media.length) content.append(renderGalleryGrid(post._media, post));
  content.append(renderRichPanels(post), renderLinks(post));

  for (const q of post._quotes) {
    const block = el('blockquote', '', 'quoted-transmission');
    block.append(el('p', tr('dlg.quoted'), 'source'), el('p', displayText(q)));
    if (q._media.length) block.append(renderGalleryGrid(q._media, post));
    block.append(renderRichPanels(q), renderLinks(q));
    content.append(block);
  }

  const stats = Object.entries(post.metrics || {})
    .map(([k, v]) => `${k}: ${v}`)
    .join(' · ');
  if (stats) content.append(el('p', stats, 'meta'));

  const actions = el('div', '', 'actions detail-actions');
  actions.append(shareButton(post), originalLink(post));
  content.append(actions);
  openDialog($('detail'));
}

function createPreview(post) {
  const wrap = el('div', '', 'media');
  const items = post._previews;
  const previews = items.map(m => m.type === 'video' ? m.poster : m.url)
    .map(safeHttpsUrl).filter(Boolean);
  if (previews.length > 1 && window.LK_TILES) {
    // The first loaded frame sets the footprint. Swapping media never moves the grid.
    const tile = el('div', '', 'tile-viewport');
    tile.setAttribute('aria-hidden', 'true');
    wrap.classList.add('gallery-preview');
    for (const [index, url] of previews.entries()) {
      const face = el('span', '', 'tile-face');
      const img = el('img');
      img.alt = '';
      img.decoding = 'async';
      face.hidden = index !== 0;
      if (!index) {
        img.loading = 'lazy';
        img.onload = () => {
          wrap.style.aspectRatio = img.naturalWidth + ' / ' + img.naturalHeight;
          if (tile.isConnected) window.LK_TILES.register(tile);
        };
        img.onerror = () => {
          // Fall through to the next image without mutating detail attachments.
          const candidate = tile.querySelector('[data-preview]');
          if (candidate) {
            img.src = candidate.dataset.preview;
            candidate.parentElement.remove();
            counter.textContent = '1 / ' + tile.children.length;
          } else {
            wrap.replaceChildren(el('div', tr('dlg.mediaCount', { count: items.length }), 'media-placeholder'));
          }
        };
        img.src = url;
      } else {
        img.dataset.preview = url;
      }
      face.append(img);
      tile.append(face);
    }
    const counter = el('small', '1 / ' + previews.length);
    counter.dataset.position = '';
    wrap.append(tile, counter);
  } else {
    wrap.append(renderMediaElement(items[0], true));
    if (items.length > 1 || post._hasVideo) {
      wrap.append(el('small', `${post._hasVideo ? '▶ · ' : ''}${tr('dlg.mediaCount', { count: items.length })}`));
    }
  }
  return wrap;
}

function createCard(post) {
  const cardEl = el('article', '', 'card');
  cardEl.dataset.postId = post.id;
  cardEl.tabIndex = 0;
  cardEl.setAttribute('aria-label', tr('dlg.openFrom', { channel: chName(post.channel) }));
  cardEl.addEventListener('keydown', (e) => {
    if (e.target === cardEl && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      openDetails(post, cardEl);
    }
  });

  const stateBadge = el('span', '', 'read-state');
  cardEl.append(stateBadge);
  markCardState(cardEl, post);

  if (post._previews.length) cardEl.append(createPreview(post));

  const body = el('div', '', 'body');
  body.append(authorLine(post), el('div', post.date ? new Date(post.date).toLocaleString(currentLocale()) : '', 'meta'));
  const snippet = displayText(post).replace(/\s+/g, ' ').trim();
  body.append(el('p', snippet.length > 180 ? `${snippet.slice(0, 177)}…` : snippet));

  const metrics = Object.entries(post.metrics || {})
    .map(([k, v]) => `${k}: ${v}`)
    .join(' · ');
  if (metrics) body.append(el('div', metrics, 'meta'));

  const actions = el('div', '', 'actions');
  const saveBtn = button(saved.has(post.id) ? 'Saved' : 'Save', () => {
    if (saved.has(post.id)) saved.delete(post.id);
    else saved.add(post.id);
    persist();
    decorate(saveBtn, 'saved', tr(saved.has(post.id) ? 'arch.saved' : 'arch.save'));
    saveBtn.setAttribute('aria-pressed', String(saved.has(post.id)));
    updateCounts();
    if (savedOnly) reset();
  });
  decorate(saveBtn, 'saved', tr(saved.has(post.id) ? 'arch.saved' : 'arch.save'));
  saveBtn.setAttribute('aria-pressed', String(saved.has(post.id)));
  saveBtn.setAttribute('aria-label', tr('dlg.toggleBookmark'));

  actions.append(saveBtn, shareButton(post), originalLink(post));
  body.append(actions);
  cardEl.append(body);
  cardEl.onclick = (e) => {
    // Saving re-renders the icon and label before this event bubbles. The
    // original event path still contains the button even if its child is gone.
    if (!e.composedPath().some(node => node.matches?.('button,a,video'))) {
      openDetails(post, cardEl);
    }
  };
  return cardEl;
}

/* ---------- Filtering, layout & pagination ---------- */

function matchesKind(post) {
  if (kind === 'all') return true;
  if (kind === 'video') return post._hasVideo;
  if (kind === 'image') return post._hasImage;
  if (kind === 'poll') return post._hasPoll;
  return !post._previews.length && !post._hasPoll;
}

function updateCounts() {
  const unreadByChannel = { All: 0 };
  for (const p of posts) {
    if (!read.has(p.id)) {
      unreadByChannel.All++;
      unreadByChannel[p.channel] = (unreadByChannel[p.channel] || 0) + 1;
    }
  }
  const channelKeys = Object.keys(CHANNEL_NAMES);
  [...$('channels').children].forEach((btn, i) => {
    const key = channelKeys[i];
    if (!btn.querySelector('.channel-count') || btn.dataset.avatar !== (snapshot.channels?.[key]?.avatar || '')) {
      btn.dataset.avatar = snapshot.channels?.[key]?.avatar || '';
      btn.replaceChildren(channelAvatar(key), el('span'), el('span', '', 'channel-count'));
    }
    btn.children[1].textContent = chName(key);
    btn.children[2].textContent = String(unreadByChannel[key] || 0);
    btn.setAttribute('aria-pressed', String(key === channel));
  });
  const chosen = $('channels').querySelector('[aria-pressed="true"]');
  if (chosen && $('channels').scrollWidth > $('channels').clientWidth) {
    const strip = $('channels');
    const offset = chosen.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    if (offset < 0 || offset + chosen.offsetWidth > strip.clientWidth) strip.scrollLeft += offset;
  }
  decorate($('unread'), 'unread', tr('arch.unreadCount', { count: unreadByChannel.All }));
  $('unread').setAttribute('aria-pressed', String(unreadOnly));
  $('saved').setAttribute('aria-pressed', String(savedOnly));
}

function updateHistoryButton() {
  const remaining = (snapshot.archive_months || []).filter((m) => !loadedMonths.has(m.path));
  const btn = $('load-history');
  if (!remaining.length) {
    btn.hidden = true;
    return;
  }
  const next = remaining[0];
  btn.hidden = false;
  decorate(btn, 'old', tr('arch.loadHistoryMonth', { month: next.month, count: next.count }));
}

function updateStatus() {
  const total = channel === 'All' ? posts.length : posts.filter((p) => p.channel === channel).length;
  const parts = [
    chName(channel),
    list.length !== total ? tr('status.transmissionsTotal', { count: list.length, total }) : tr('status.transmissions', { count: list.length }),
    tr('status.showing', { count: shown }),
  ];
  if (snapshot.updated) parts.push(tr('status.updated', { date: new Date(snapshot.updated).toLocaleString(currentLocale()) }));
  if (snapshot.errors?.length) parts.push(snapshot.errors.join('; '));
  $('status').textContent = parts.join(' · ');
}

// Keep the DOM in chronological order. Size rows from observed border boxes
// instead of forcing layout after every insertion or remounting on resize.
const cardSizes = 'ResizeObserver' in window ? new ResizeObserver(entries => {
  // Four-pixel tracks with a 16px gap between cards.
  for (const entry of entries) {
    const card = entry.target;
    if (!card.isConnected) continue;
    const height = entry.borderBoxSize?.[0]?.blockSize || card.offsetHeight;
    const span = 'span ' + Math.ceil((height + 16) / 4);
    if (card.style.gridRowEnd !== span) card.style.gridRowEnd = span;
  }
}) : null;

function appendCards() {
  if (busy) return;
  busy = true;
  try {
    const end = Math.min(shown + 20, list.length);
    const batch = document.createDocumentFragment();
    for (; shown < end; shown++) {
      const card = createCard(list[shown]);
      batch.append(card);
      if ($('gallery').classList.contains('masonry')) cardSizes.observe(card);
    }
    $('gallery').append(batch);
    $('more').hidden = shown >= list.length;
    updateHistoryButton();
    updateStatus();
  } finally {
    busy = false;
  }
}

function layout() {
  const gallery = $('gallery');
  window.LK_TILES?.release(gallery);
  cardSizes?.disconnect();
  gallery.replaceChildren();
  gallery.className = $('view').value === 'square' ? 'square' : (cardSizes && list.length ? 'masonry' : '');
  shown = 0;
  appendCards();
  if (!list.length) gallery.append(el('p', tr('status.empty')));
}

function animateGallery() {
  if (!reducedMotion() && $('gallery').animate) {
    $('gallery').animate(
      [
        { opacity: 0.25, transform: 'translateY(7px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 260, easing: 'ease-out' }
    );
  }
}

function reset({ skipAnimation = false } = {}) {
  syncUrlState();
  updateCounts();
  const terms = $('search').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const sortDir = $('sort').value === 'new' ? -1 : 1;
  list = posts
    .filter(
      (p) =>
        (channel === 'All' || p.channel === channel) &&
        (!savedOnly || saved.has(p.id)) &&
        (!unreadOnly || !read.has(p.id)) &&
        matchesKind(p) &&
        terms.every((t) => p._search.includes(t))
    )
    .sort((a, b) => sortDir * (a._timestamp - b._timestamp));
  layout();
  if (!skipAnimation) animateGallery();
}

/* ---------- Data loading & sharded history ---------- */

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  $('refresh').disabled = true;
  $('status').textContent = tr('status.retrieving');
  try {
    const res = await fetch(`feeds.json?${Date.now()}`);
    if (!res.ok) throw Error('Snapshot unavailable');
    const data = await res.json();
    const incoming = data.posts.map(preprocessPost);
    snapshot = data;
    loadedMonths = new Set();
    posts = incoming;
    handleNewPostsCheck(posts, snapshot, { fromPoll: false });
    lastPollAt = Date.now();
    reset();
    restorePosition();
  } catch (err) {
    $('status').textContent = tr('status.snapshotErr', { msg: err.message });
  } finally {
    refreshing = false;
    $('refresh').disabled = false;
  }
}

async function loadNextHistoryShard() {
  const remaining = (snapshot.archive_months || []).filter((m) => !loadedMonths.has(m.path));
  if (!remaining.length) return;
  const next = remaining[0];
  const btn = $('load-history');
  const sourceSnapshot = snapshot;
  btn.disabled = true;
  try {
    const res = await fetch(`${next.path}?${Date.now()}`);
    if (!res.ok) throw Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (sourceSnapshot !== snapshot) return;
    const existingIds = new Set(posts.map((p) => p.id));
    for (const raw of data.posts || []) {
      if (!existingIds.has(raw.id)) {
        posts.push(preprocessPost(raw));
        existingIds.add(raw.id);
      }
    }
    loadedMonths.add(next.path);
    const limit = shown;
    reset({ skipAnimation: true });
    while (shown < limit && shown < list.length) appendCards();
  } catch (err) {
    $('status').textContent = tr('status.shardErr', { month: next.month, msg: err.message });
  } finally {
    btn.disabled = false;
  }
}

/* ---------- Activity & backup state ---------- */

function loadActivity() {
  try {
    const a = JSON.parse(localStorage.getItem('lk-activity') || '{}');
    return {
      visits: Number(a.visits) || 0,
      opens: Number(a.opens) || 0,
      ids: Array.isArray(a.ids) ? a.ids : [],
    };
  } catch {
    return { visits: 0, opens: 0, ids: [] };
  }
}

function saveActivity(a) {
  try {
    localStorage.setItem('lk-activity', JSON.stringify(a));
  } catch {
    /* ignore */
  }
}

const activity = loadActivity();
activity.visits++;
saveActivity(activity);

function recordInteraction(post) {
  activity.opens++;
  if (!activity.ids.includes(post.id)) activity.ids.push(post.id);
  saveActivity(activity);
}

function renderActivityRow(label, items, avatarEl) {
  const total = items.length;
  const readCount = items.filter((p) => read.has(p.id)).length;
  const savedCount = items.filter((p) => saved.has(p.id)).length;
  const row = el('section', '', 'activity-row');
  const head = el('div', '', 'activity-row-head');
  if (avatarEl) head.append(avatarEl);
  head.append(el('strong', label), el('span', tr('act.readRatio', { read: readCount, total }), 'meta'));
  const progress = el('progress');
  progress.max = Math.max(1, total);
  progress.value = readCount;
  progress.setAttribute('aria-label', tr('act.progressAria', { label }));
  row.append(
    head,
    progress,
    el('p', tr('act.rowMeta', { unread: total - readCount, saved: savedCount, pct: total ? Math.round((readCount / total) * 100) : 0 }), 'meta')
  );
  return row;
}

function renderActivity() {
  const container = $('activity-content');
  const readCount = posts.filter((p) => read.has(p.id)).length;
  container.replaceChildren(el('p', tr('act.personal'), 'source'));
  const grid = el('div', '', 'activity-grid');
  for (const [label, value] of [
    [tr('act.visits'), activity.visits],
    [tr('act.opens'), activity.opens],
    [tr('act.distinct'), new Set(activity.ids).size],
    [tr('act.readIn'), readCount],
    [tr('act.unreadIn'), posts.length - readCount],
    [tr('act.savedIn'), posts.filter((p) => saved.has(p.id)).length],
  ]) {
    const tile = el('div', '', 'activity-tile');
    tile.append(el('span', label, 'meta'), el('strong', String(value)));
    grid.append(tile);
  }
  container.append(grid, el('h3', tr('act.progress')), renderActivityRow(tr('act.allTransmissions'), posts));
  container.append(el('h3', tr('act.byChannel')));
  for (const key of Object.keys(CHANNEL_NAMES).filter((k) => k !== 'All')) {
    container.append(renderActivityRow(CHANNEL_NAMES[key], posts.filter((p) => p.channel === key), channelAvatar(key)));
  }
  container.append(el('h3', tr('act.byType')));
  for (const [key, label, test] of [
    ['image', tr('arch.type.image'), (p) => p._hasImage],
    ['video', tr('arch.type.video'), (p) => p._hasVideo],
    ['poll', tr('arch.type.poll'), (p) => p._hasPoll],
    ['text', tr('arch.type.text'), (p) => !p._previews.length && !p._hasPoll],
  ]) {
    container.append(renderActivityRow(label, posts.filter(test), icon(key)));
  }
  container.append(el('p', tr('act.note'), 'meta'));
}

function exportState() {
  const payload = {
    version: 1,
    exported: new Date().toISOString(),
    saved: [...saved],
    read: [...read],
    activity,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `licht-kreis-state-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  $('backup-status').textContent = tr('act.exported');
}

async function importState(file) {
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.saved) || !Array.isArray(data.read)) {
      throw Error(tr('act.invalidBackup'));
    }
    saved.clear();
    read.clear();
    for (const id of data.saved) if (typeof id === 'string') saved.add(id);
    for (const id of data.read) if (typeof id === 'string') read.add(id);
    persist();
    if (data.activity && typeof data.activity === 'object') {
      activity.visits = Number(data.activity.visits) || activity.visits;
      activity.opens = Number(data.activity.opens) || activity.opens;
      activity.ids = Array.isArray(data.activity.ids) ? data.activity.ids : activity.ids;
      saveActivity(activity);
    }
    $('backup-status').textContent = tr('act.imported', { saved: saved.size, read: read.size });
    renderActivity();
    reset({ skipAnimation: true });
  } catch (err) {
    $('backup-status').textContent = tr('act.importErr', { msg: err.message });
  }
}

/* ---------- Health dialog ---------- */

function renderHealth() {
  const container = $('health-content');
  const allMedia = posts.flatMap((p) => p._media);
  container.replaceChildren();
  for (const [k, v] of Object.entries({
    [tr('hlth.lastUpdate')]: snapshot.updated || tr('hlth.unknown'),
    [tr('hlth.lastRss')]: snapshot.last_rss_success || tr('hlth.unknown'),
    [tr('hlth.lastEnrich')]: snapshot.last_enrichment || tr('hlth.unknown'),
    [tr('hlth.loaded')]: posts.length,
    [tr('hlth.total')]: snapshot.total_posts || posts.length,
    [tr('hlth.enriched')]: posts.filter((p) => Object.keys(p.metrics || {}).length).length,
    [tr('hlth.videos')]: allMedia.filter((m) => m.type === 'video').length,
    [tr('hlth.pendingThumbs')]: allMedia.filter((m) => m.type === 'video-thumbnail').length,
    [tr('hlth.errors')]: snapshot.errors?.join('; ') || tr('hlth.none'),
  })) {
    const row = el('div', '', 'poll-row');
    row.append(el('span', k), el('strong', String(v)));
    container.append(row);
  }
  for (const [id, h] of Object.entries(snapshot.rss_health || {}).sort((a, b) =>
    (CHANNEL_NAMES[a[0]] || a[0]).localeCompare(CHANNEL_NAMES[b[0]] || b[0])
  )) {
    const section = el('section', '', 'poll-row');
    const details = el('div');
    details.append(
      el('strong', CHANNEL_NAMES[id] || id),
      el('p', tr(h.status === 'ok' ? 'hlth.available' : 'hlth.unavailable')),
      el('p', tr('hlth.lastSuccess', { date: h.last_success || tr('hlth.unknown') })),
      el('p', tr('hlth.lastProvider', { provider: h.provider || tr('hlth.unknown') }))
    );
    if (h.providers) {
      for (const [host, stat] of Object.entries(h.providers)) {
        const line = stat.status === 'ok'
          ? `${host}: ok`
          : `${host}: ${stat.status}${stat.error ? ` (${stat.error})` : ''}`;
        details.append(el('p', line, 'meta'));
      }
    }
    if (h.error) details.append(el('p', h.error));
    section.append(details);
    container.append(section);
  }
  openDialog($('health-dialog'));
}

/* ---------- Scroll restoration ---------- */

function restorePosition() {
  if (restored) return;
  restored = true;
  try {
    const state = JSON.parse(sessionStorage.getItem('lk-position') || 'null');
    if (!state || state.url !== location.href) return;
    while (shown < Math.min(state.shown, list.length)) appendCards();
    requestAnimationFrame(() => requestAnimationFrame(() => scrollTo({ top: state.y, behavior: 'instant' })));
  } catch {
    /* ignore */
  }
}

window.addEventListener('pagehide', () => {
  try {
    sessionStorage.setItem('lk-position', JSON.stringify({ url: location.href, y: scrollY, shown }));
  } catch {
    /* ignore */
  }
});

/* ---------- Bootstrapping ---------- */

try {
  $('sort').value = localStorage.getItem('lk-sort') || 'new';
  $('view').value = localStorage.getItem('lk-view') || 'masonry';
} catch {
  /* ignore */
}

readUrlState();

for (const key of Object.keys(CHANNEL_NAMES)) {
  const btn = button(CHANNEL_NAMES[key], () => {
    channel = key;
    reset();
  });
  btn.setAttribute('aria-pressed', String(key === channel));
  $('channels').append(btn);
}

for (const [k, label] of [
  ['all', 'All media'],
  ['image', 'Images'],
  ['video', 'Videos'],
  ['poll', 'Polls'],
  ['text', 'Text'],
]) {
  const btn = button(label, () => {
    kind = k;
    for (const child of $('types').children) {
      child.setAttribute('aria-pressed', String(child === btn));
    }
    reset();
  });
  decorate(btn, k, label);
  btn.setAttribute('aria-pressed', String(k === kind));
  $('types').append(btn);
}

for (const id of ['view', 'sort']) {
  const select = $(id);
  const group = el('div', '', 'choice-group');
  group.setAttribute('role', 'group');
  group.dataset.selectId = select.id;
  group.setAttribute('aria-label', select.getAttribute('aria-label'));
  for (const opt of select.options) {
    const label = opt.value === 'square' ? 'Grid' : opt.textContent;
    const btn = button(label, () => {
      select.value = opt.value;
      select.dispatchEvent(new Event('change'));
      sync();
    });
    decorate(btn, opt.value === 'square' ? 'all' : opt.value, label);
    btn.dataset.value = opt.value;
    group.append(btn);
  }
  function sync() {
    for (const b of group.children) {
      b.setAttribute('aria-pressed', String(b.dataset.value === select.value));
    }
  }
  select.hidden = true;
  select.after(group);
  select.addEventListener('change', sync);
  sync();
}

$('view').onchange = () => {
  try {
    localStorage.setItem('lk-view', $('view').value);
  } catch {
    /* ignore */
  }
  reset();
};

$('sort').onchange = () => {
  try {
    localStorage.setItem('lk-sort', $('sort').value);
  } catch {
    /* ignore */
  }
  reset();
};

$('search').oninput = () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => reset({ skipAnimation: true }), 150);
};

$('saved').onclick = () => {
  savedOnly = !savedOnly;
  reset();
};

$('unread').onclick = () => {
  unreadOnly = !unreadOnly;
  reset();
};

$('mark-all-read').onclick = () => {
  if (!list.length) return;
  for (const p of list) read.add(p.id);
  persist();
  updateCounts();
  for (const cardEl of $('gallery').querySelectorAll('article')) {
    markCardState(cardEl, { id: cardEl.dataset.postId });
  }
  if (unreadOnly) reset({ skipAnimation: true });
};

$('more').onclick = appendCards;
$('load-history').onclick = loadNextHistoryShard;
$('notify').onclick = toggleNotifications;
$('refresh').onclick = refresh;

/* ---------- Event Calendar & Redeem Codes ---------- */

const REDEEMED_KEY = 'lk-redeemed';
const redeemed = loadSet(REDEEMED_KEY);
let curatedEvents = [];
let curatedCodes = [];
let calMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let calSelectedDay = null;
let calChannel = 'All';
let codesChannel = 'All';

function persistRedeemed() {
  try {
    localStorage.setItem(REDEEMED_KEY, JSON.stringify([...redeemed]));
  } catch {
    /* ignore storage quota errors */
  }
}

const MONTH_MAP = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2,
  apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6,
  aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9,
  nov: 10, november: 10, dec: 11, december: 11,
};

const EVENT_KW_RE = /\b(?:event|beta|test|launch|release|maintenance|banner|livestream|stream|broadcast|campaign|giveaway|deadline|pre-?register|drop|drops|top-?up|available|update|mystery box|returns?)\b/i;
const DATE_RE = /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?\b|\b(\d{4})-(\d{2})-(\d{2})\b/gi;
const CODE_RE = /\b(?:redeem(?:\s*code)?|gift\s*code|promo\s*code|bonus\s*code|claim\s*code|code)\s*(?::|is|\-)\s*([A-Z0-9]{6,20})\b/gi;
const CODE_STOPWORDS = new Set(['BELOW', 'HERE', 'THIS', 'THAT', 'WITH', 'FROM', 'YOUR', 'ONLY', 'MORE', 'FREE', 'GAME', 'LINK', 'OPEN', 'NOW', 'SOON', 'INFO', 'HTTPS', 'HTTP', 'EVENT', 'UPDATE', 'REWARD', 'REWARDS', 'ACTIVE', 'PLEASE', 'DETAIL', 'DETAILS', 'SERVER']);

function isoDay(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function parseIsoDate(raw) {
  if (!raw) return null;
  const m = String(raw).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function extractDatesFromText(text, refDate) {
  const found = [];
  const seen = new Set();
  const baseYear = refDate ? refDate.getFullYear() : new Date().getFullYear();
  let match;
  DATE_RE.lastIndex = 0;
  while ((match = DATE_RE.exec(text)) !== null) {
    let d;
    if (match[1]) {
      const month = MONTH_MAP[match[1].toLowerCase()];
      const day = Number(match[2]);
      let year = match[3] ? Number(match[3]) : baseYear;
      if (!match[3] && refDate && month < refDate.getMonth() - 6) year += 1;
      if (month === undefined || day < 1 || day > 31) continue;
      d = new Date(year, month, day);
    } else {
      d = new Date(Number(match[4]), Number(match[5]) - 1, Number(match[6]));
    }
    if (Number.isNaN(d.getTime())) continue;
    const key = isoDay(d);
    if (!seen.has(key)) {
      seen.add(key);
      found.push(d);
    }
  }
  found.sort((a, b) => a - b);
  return found;
}

function cleanEventTitle(raw) {
  const lines = String(raw || '').split('\n').map((l) => l.replace(/https?:\/\/\S+/g, '').trim()).filter((l) => l.length > 4);
  const pick = lines[0] || String(raw || '').replace(/\s+/g, ' ').trim();
  return pick.replace(/\s+/g, ' ').slice(0, 96);
}

function buildEventsList() {
  const items = [];
  for (const ev of curatedEvents) {
    const start = parseIsoDate(ev.start);
    if (!start) continue;
    const end = parseIsoDate(ev.end) || start;
    items.push({
      id: ev.id || `manual-${ev.channel}-${ev.title}-${isoDay(start)}`,
      channel: ev.channel || 'All',
      title: String(ev.title || 'Event'),
      start,
      end: end < start ? start : end,
      url: safeHttpsUrl(ev.url || ''),
      post: null,
      source: 'manual',
    });
  }

  for (const p of posts) {
    const text = `${p.title || ''}\n${p.text || ''}`;
    if (!EVENT_KW_RE.test(text)) continue;
    const ref = p._timestamp ? new Date(p._timestamp) : new Date();
    const dates = extractDatesFromText(text, ref);
    if (!dates.length) continue;
    const start = dates[0];
    const end = dates.length > 1 ? dates[dates.length - 1] : start;
    items.push({
      id: `post-${p.id}`,
      channel: p.channel,
      title: cleanEventTitle(p.title || p.text),
      start,
      end,
      url: null,
      post: p,
      source: 'feed',
    });
  }

  items.sort((a, b) => a.start - b.start || a.end - b.end);
  return items;
}

function eventStatus(ev, today) {
  if (ev.end < today) return 'past';
  if (ev.start > today) return 'soon';
  const daysLeft = Math.ceil((ev.end - today) / 86400000);
  return daysLeft <= 3 ? 'ending' : 'live';
}

function fillChannelSelect(selectEl, currentVal) {
  if (!selectEl) return;
  selectEl.replaceChildren();
  const keys = Object.keys(CHANNEL_NAMES);
  for (const k of keys) {
    const opt = document.createElement('option');
    opt.value = k;
    opt.textContent = k === 'All' ? tr('cal.allChannels') : chName(k);
    selectEl.append(opt);
  }
  selectEl.value = keys.includes(currentVal) ? currentVal : 'All';
}

function formatDateRange(start, end) {
  const loc = currentLocale();
  const fmt = new Intl.DateTimeFormat(loc, { month: 'short', day: 'numeric' });
  if (isoDay(start) === isoDay(end)) {
    return new Intl.DateTimeFormat(loc, { month: 'short', day: 'numeric', year: 'numeric' }).format(start);
  }
  return `${fmt.format(start)} – ${new Intl.DateTimeFormat(loc, { month: 'short', day: 'numeric', year: 'numeric' }).format(end)}`;
}

function renderCalendar() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const allEvents = buildEventsList();
  const filtered = calChannel === 'All' ? allEvents : allEvents.filter((e) => e.channel === calChannel);

  fillChannelSelect($('cal-channel'), calChannel);
  $('cal-month-label').textContent = new Intl.DateTimeFormat(currentLocale(), { month: 'long', year: 'numeric' }).format(calMonth);

  const grid = $('cal-grid');
  grid.replaceChildren();
  const dowFmt = new Intl.DateTimeFormat(currentLocale(), { weekday: 'short' });
  for (let i = 0; i < 7; i++) {
    const ref = new Date(2026, 0, 4 + i);
    grid.append(el('div', dowFmt.format(ref), 'cal-dow'));
  }

  const first = new Date(calMonth.getFullYear(), calMonth.getMonth(), 1);
  const startGrid = new Date(first);
  startGrid.setDate(first.getDate() - first.getDay());

  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(startGrid);
    cellDate.setDate(startGrid.getDate() + i);
    const key = isoDay(cellDate);
    const count = filtered.filter((e) => e.start <= cellDate && e.end >= cellDate).length;

    const btn = el('button', '', 'cal-cell');
    btn.type = 'button';
    if (cellDate.getMonth() !== calMonth.getMonth()) btn.classList.add('is-muted');
    if (key === isoDay(today)) btn.classList.add('is-today');
    if (calSelectedDay === key) btn.classList.add('is-selected');
    btn.append(el('span', String(cellDate.getDate())));

    const dots = el('span', '', 'cal-dots');
    for (let d = 0; d < Math.min(count, 3); d++) dots.append(el('span', '', 'cal-dot'));
    btn.append(dots);
    btn.onclick = () => {
      calSelectedDay = calSelectedDay === key ? null : key;
      renderCalendar();
    };
    grid.append(btn);
  }

  const clearBtn = $('cal-clear-day');
  let listItems;
  if (calSelectedDay) {
    const sel = parseIsoDate(calSelectedDay);
    $('cal-list-title').textContent = tr('cal.selectedDay', {
      date: new Intl.DateTimeFormat(currentLocale(), { month: 'short', day: 'numeric', year: 'numeric' }).format(sel),
    });
    clearBtn.hidden = false;
    listItems = filtered.filter((e) => e.start <= sel && e.end >= sel);
  } else {
    $('cal-list-title').textContent = tr('cal.upcoming');
    clearBtn.hidden = true;
    listItems = filtered.filter((e) => e.end >= today);
  }

  const listEl = $('cal-list');
  listEl.replaceChildren();
  if (!listItems.length) {
    listEl.append(el('p', tr('cal.empty'), 'meta'));
    return;
  }

  for (const ev of listItems.slice(0, 60)) {
    const row = el('div', '', 'event-item');
    const main = el('div', '', 'event-main');
    const meta = el('div', '', 'event-meta-row');
    if (ev.channel !== 'All') meta.append(channelAvatar(ev.channel));
    meta.append(el('span', chName(ev.channel)), el('span', '·'), el('span', formatDateRange(ev.start, ev.end)));
    const st = eventStatus(ev, today);
    const pill = el('span', tr(`cal.${st}`), `status-pill is-${st}`);
    meta.append(pill);
    meta.append(el('span', tr(ev.source === 'manual' ? 'cal.sourceManual' : 'cal.sourceFeed'), 'status-pill'));
    main.append(meta, el('div', ev.title, 'event-title'));
    row.append(main);

    if (ev.post) {
      row.append(button(tr('cal.openPost'), () => {
        closeDialog($('calendar-dialog'));
        openDetails(ev.post);
      }));
    } else if (ev.url) {
      const a = el('a', tr('cal.openLink'), 'action-link');
      a.href = ev.url;
      a.target = '_blank';
      a.rel = 'noreferrer';
      row.append(a);
    }
    listEl.append(row);
  }
}

function buildCodesList() {
  const map = new Map();
  for (const item of curatedCodes) {
    const code = String(item.code || '').trim();
    if (!code) continue;
    const key = `${item.channel || 'All'}:${code.toUpperCase()}`;
    map.set(key, {
      id: key,
      channel: item.channel || 'All',
      code,
      reward: item.reward || '',
      expires: parseIsoDate(item.expires),
      source: 'manual',
    });
  }

  for (const p of posts) {
    const text = `${p.title || ''}\n${p.text || ''}`;
    let m;
    CODE_RE.lastIndex = 0;
    while ((m = CODE_RE.exec(text)) !== null) {
      const code = m[1].toUpperCase();
      if (CODE_STOPWORDS.has(code) || (!/\d/.test(code) && code.length < 8)) continue;
      const key = `${p.channel}:${code}`;
      if (!map.has(key)) {
        map.set(key, {
          id: key,
          channel: p.channel,
          code,
          reward: cleanEventTitle(p.title || p.text),
          expires: null,
          source: 'feed',
        });
      }
    }
  }
  return [...map.values()];
}

function renderCodes() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  fillChannelSelect($('codes-channel'), codesChannel);
  const showExpired = Boolean($('codes-show-expired')?.checked);

  let items = buildCodesList();
  if (codesChannel !== 'All') items = items.filter((c) => c.channel === codesChannel);

  const activeTotal = items.filter((c) => !c.expires || c.expires >= today).length;
  const redeemedTotal = items.filter((c) => redeemed.has(c.id)).length;
  $('codes-summary').textContent = tr('codes.count', { active: activeTotal, redeemed: redeemedTotal });

  if (!showExpired) items = items.filter((c) => !c.expires || c.expires >= today);

  const listEl = $('codes-list');
  listEl.replaceChildren();
  if (!items.length) {
    listEl.append(el('p', tr('codes.empty'), 'meta'));
    return;
  }

  for (const c of items) {
    const isExpired = c.expires && c.expires < today;
    const isRedeemed = redeemed.has(c.id);
    const row = el('div', '', `code-item${isRedeemed ? ' is-redeemed' : ''}`);
    const main = el('div', '', 'code-main');
    const meta = el('div', '', 'code-meta-row');
    if (c.channel !== 'All') meta.append(channelAvatar(c.channel));
    meta.append(el('span', chName(c.channel)));
    meta.append(el('span', tr(isExpired ? 'codes.statusExpired' : 'codes.statusActive'), `status-pill is-${isExpired ? 'expired' : 'active'}`));
    meta.append(el('span', tr(c.source === 'manual' ? 'codes.sourceManual' : 'codes.sourceFeed'), 'status-pill'));
    if (c.expires) {
      meta.append(el('span', tr('codes.expires', { date: new Intl.DateTimeFormat(currentLocale(), { month: 'short', day: 'numeric', year: 'numeric' }).format(c.expires) })));
    }
    main.append(meta, el('code', c.code, 'code-value'));
    if (c.reward) main.append(el('span', c.reward, 'meta'));
    row.append(main);

    const actions = el('div', '', 'code-actions');
    actions.append(button(tr('codes.copy'), async () => {
      try {
        await navigator.clipboard.writeText(c.code);
        showToast(tr('codes.copied', { code: c.code }), { duration: 3000 });
      } catch {
        showToast(tr('share.manual'), { duration: 4000 });
      }
    }));
    const claimBtn = button(tr(isRedeemed ? 'codes.markRedeemed' : 'codes.markActive'), () => {
      if (redeemed.has(c.id)) redeemed.delete(c.id);
      else redeemed.add(c.id);
      persistRedeemed();
      renderCodes();
    });
    if (isRedeemed) claimBtn.setAttribute('aria-pressed', 'true');
    actions.append(claimBtn);
    row.append(actions);
    listEl.append(row);
  }
}

async function loadCuratedExtras() {
  try {
    const r = await fetch(`events.json?${Date.now()}`);
    if (r.ok) {
      const d = await r.json();
      curatedEvents = Array.isArray(d.events) ? d.events : [];
    }
  } catch { /* optional file */ }
  try {
    const r = await fetch(`codes.json?${Date.now()}`);
    if (r.ok) {
      const d = await r.json();
      curatedCodes = Array.isArray(d.codes) ? d.codes : [];
    }
  } catch { /* optional file */ }
}

$('calendar').onclick = () => {
  renderCalendar();
  openDialog($('calendar-dialog'));
};
$('calendar-close').onclick = () => closeDialog($('calendar-dialog'));
$('cal-prev').onclick = () => {
  calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1);
  renderCalendar();
};
$('cal-next').onclick = () => {
  calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1);
  renderCalendar();
};
$('cal-today').onclick = () => {
  const now = new Date();
  calMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  calSelectedDay = isoDay(now);
  renderCalendar();
};
$('cal-clear-day').onclick = () => {
  calSelectedDay = null;
  renderCalendar();
};
$('cal-channel').onchange = (e) => {
  calChannel = e.target.value;
  renderCalendar();
};
$('codes').onclick = () => {
  renderCodes();
  openDialog($('codes-dialog'));
};
$('codes-close').onclick = () => closeDialog($('codes-dialog'));
$('codes-channel').onchange = (e) => {
  codesChannel = e.target.value;
  renderCodes();
};
$('codes-show-expired').onchange = renderCodes;
$('health').onclick = renderHealth;
$('health-close').onclick = () => closeDialog($('health-dialog'));
$('activity').onclick = () => {
  renderActivity();
  openDialog($('activity-dialog'));
};
$('activity-close').onclick = () => closeDialog($('activity-dialog'));
$('export-state').onclick = exportState;
$('import-state').onclick = () => $('import-file').click();
$('import-file').onchange = (e) => {
  importState(e.target.files?.[0]);
  e.target.value = '';
};
$('share-close').onclick = () => closeDialog($('share-dialog'));
$('close').onclick = () => closeDialog($('detail'));
$('light-close').onclick = () => closeDialog($('lightbox'));
$('light-prev').onclick = () => moveLightbox(-1);
$('light-next').onclick = () => moveLightbox(1);

for (const id of ['detail', 'lightbox', 'calendar-dialog', 'codes-dialog', 'health-dialog', 'activity-dialog', 'share-dialog']) {
  wireDialog($(id));
}

$('detail').addEventListener('close', () => {
  $('content').replaceChildren();
  if (unreadOnly) reset({ skipAnimation: true });
  if (lastTriggerCard?.isConnected) lastTriggerCard.focus();
  lastTriggerCard = null;
});

$('lightbox').addEventListener('close', () => {
  cleanupMedia($('light-stage'));
  $('light-stage').replaceChildren();
  $('lightbox').classList.remove('gallery-expanded');
  decorate(fullscreenBtn, 'fullscreen', tr('dlg.fullscreen'));
  fullscreenBtn.setAttribute('aria-pressed', 'false');
  $('filmstrip').replaceChildren();
});

$('lightbox').addEventListener('keydown', (e) => {
  if (e.target.closest('video')) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    moveLightbox(e.key === 'ArrowLeft' ? -1 : 1);
  }
});

let touchStart = null;
$('light-stage').addEventListener(
  'touchstart',
  (e) => {
    if (e.target.closest('video,button,a')) return;
    touchStart = [e.changedTouches[0].clientX, e.changedTouches[0].clientY];
  },
  { passive: true }
);
$('light-stage').addEventListener(
  'touchend',
  (e) => {
    if (!touchStart) return;
    const dx = e.changedTouches[0].clientX - touchStart[0];
    const dy = e.changedTouches[0].clientY - touchStart[1];
    touchStart = null;
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.5 && lightItems.length > 1) {
      moveLightbox(dx < 0 ? 1 : -1);
    }
  },
  { passive: true }
);
$('light-stage').addEventListener('touchcancel', () => {
  touchStart = null;
});

const fullscreenBtn = decorate(
  button(tr('dlg.fullscreen'), () => {
    const dlg = $('lightbox');
    const active = dlg.classList.toggle('gallery-expanded');
    decorate(fullscreenBtn, 'fullscreen', tr(active ? 'dlg.exitFullscreen' : 'dlg.fullscreen'));
    fullscreenBtn.setAttribute('aria-pressed', String(active));
  }),
  'fullscreen',
  tr('dlg.fullscreen')
);
$('light-close').before(fullscreenBtn);

if ('IntersectionObserver' in window) {
  new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting) && shown < list.length) appendCards();
    },
    { rootMargin: '250px' }
  ).observe($('sentinel'));
}

document.addEventListener('keydown', (e) => {
  if (
    e.target.closest('input,textarea,select,video,button') ||
    document.querySelector('dialog[open]') ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey
  ) {
    return;
  }
  if (e.key === '/') {
    e.preventDefault();
    $('search').focus();
  }
});

function refreshStaticLabels() {
  for (const [id, glyph, key] of [
    ['saved', 'saved', 'arch.saved'],
    ['mark-all-read', 'read', 'arch.markAllRead'],
    ['refresh', 'refresh', 'arch.refresh'],
    ['calendar', 'calendar', 'arch.calendar'],
    ['codes', 'codes', 'arch.codes'],
    ['calendar-close', 'close', 'dlg.close'],
    ['codes-close', 'close', 'dlg.close'],
    ['health', 'health', 'arch.health'],
    ['activity', 'poll', 'arch.activity'],
    ['more', 'next', 'arch.loadMore'],
    ['close', 'close', 'dlg.close'],
    ['light-close', 'close', 'dlg.close'],
    ['light-prev', 'prev', 'dlg.prev'],
    ['light-next', 'next', 'dlg.next'],
    ['health-close', 'close', 'dlg.close'],
    ['activity-close', 'close', 'dlg.close'],
    ['share-close', 'close', 'dlg.close'],
  ]) {
    const node = $(id);
    if (node) decorate(node, glyph, tr(key));
  }
  const typeKeys = ['all', 'image', 'video', 'poll', 'text'];
  [...($('types')?.children || [])].forEach((btn, i) => {
    const k = typeKeys[i];
    if (k) decorate(btn, k, tr(`arch.type.${k}`));
  });
  document.querySelectorAll('.choice-group[data-select-id]').forEach((group) => {
    const sel = $(group.dataset.selectId);
    if (!sel) return;
    group.setAttribute('aria-label', sel.getAttribute('aria-label') || '');
    [...group.children].forEach((btn, i) => {
      const opt = sel.options[i];
      if (opt) decorate(btn, opt.value === 'square' ? 'all' : opt.value, opt.textContent);
    });
  });
  decorate(fullscreenBtn, 'fullscreen', tr($('lightbox').classList.contains('gallery-expanded') ? 'dlg.exitFullscreen' : 'dlg.fullscreen'));
  updateNotifyButton();
  updateCounts();
  updateHistoryButton();
  updateStatus();
  if ($('calendar-dialog')?.open) renderCalendar();
  if ($('codes-dialog')?.open) renderCodes();
  if (posts.length) {
    const limit = shown;
    reset({ skipAnimation: true });
    while (shown < limit && shown < list.length) appendCards();
  }
}

document.addEventListener('lk:langchange', refreshStaticLabels);
refreshStaticLabels();

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && notifyEnabled && Date.now() - lastPollAt > 2 * 60 * 1000) {
    checkForNewPosts();
  }
});
if (notifyEnabled) startNotifyPolling();
loadCuratedExtras();
refresh();
