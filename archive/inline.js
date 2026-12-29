/* One on-demand video element across the whole gallery. The lightbox and
   cards use the same attachment validation, source loader and teardown. */
function createInlineGallery() {
  const toggle = $('autoplay');
  const key = 'lk-autoplay';
  const visible = new Set();
  const states = new WeakMap();
  let active = null, timer, enabled = false;
  try { enabled = localStorage.getItem(key) === '1'; } catch { /* session only */ }

  const observer = window.IntersectionObserver && new IntersectionObserver(entries => {
    for (const {target, intersectionRatio: ratio} of entries) {
      const state = states.get(target);
      if (!state || !target.isConnected) continue;
      if (ratio >= 0.55) visible.add(state);
      else visible.delete(state);
      if (ratio === 0) {
        state.next = 0;
        state.hold = false;
        if (state !== active?.state) register(state);
      }
      if (state === active?.state && (active.auto ? ratio < 0.55 : ratio === 0)
          && document.fullscreenElement !== active.video && document.pictureInPictureElement !== active.video) {
        stop();
      }
    }
    schedule();
  }, {threshold: [0, 0.01, 0.55]});

  function label() {
    toggle.hidden = !observer;
    toggle.title = tr('inline.hint');
    toggle.setAttribute('aria-description', toggle.title);
    const suspended = enabled && (reducedMotion() || navigator.connection?.saveData);
    const text = tr('inline.autoplay') + (suspended ? ' · ' + tr('inline.paused') : '');
    toggle.setAttribute('aria-checked', String(enabled));
    toggle.replaceChildren(icon('video'), el('span', text), el('i'));
  }
  function blocked() {
    return document.hidden || !!document.querySelector('dialog[open]');
  }
  function allowed() {
    return enabled && !reducedMotion() && !navigator.connection?.saveData && !blocked();
  }
  function schedule() {
    clearTimeout(timer);
    if (active || !allowed() || !visible.size) return;
    // Debounce fast scrolling. Each video gets one turn per viewport visit.
    timer = setTimeout(() => {
      if (active || !allowed()) return;
      for (const state of visible) {
        if (state.hold || !state.wrap.isConnected || state.next >= state.videos.length) continue;
        play(state, state.videos[state.next++], true);
        return;
      }
    }, 400);
  }
  function sync() {
    label();
    if (active && (blocked() || (active.auto && !allowed()))) stop();
    schedule();
  }
  toggle.onclick = () => {
    enabled = !enabled;
    try { localStorage.setItem(key, enabled ? '1' : '0'); } catch { /* session only */ }
    if (enabled) for (const state of visible) {
      state.next = 0;
      state.hold = false;
    }
    sync();
  };
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('lk:dialog', sync);
  navigator.connection?.addEventListener?.('change', sync);
  window.addEventListener('pagehide', () => { clearTimeout(timer); stop(); });
  window.addEventListener('pageshow', sync);
  new MutationObserver(sync).observe(document.documentElement, {attributes:true, attributeFilter:['data-still']});

  function register(state) {
    if (!state.hold && !state.wrap.classList.contains('fit')) {
      window.LK_TILES?.register(state.tile, state.index);
    }
  }
  function stop() {
    if (!active) return;
    const {state, video, timeout} = active;
    active = null;
    clearTimeout(timeout);
    cleanupMedia(state.wrap);
    video.remove();
    state.wrap.classList.remove('playing', 'sampling');
    state.stop.hidden = true;
    state.tile.inert = false;
    state.play.hidden = false;
    register(state);
  }
  function select(state, index) {
    window.LK_TILES?.release(state.wrap);
    state.wrap.classList.remove('fit');
    state.index = index;
    const face = state.tile.children[index];
    for (const child of state.tile.children) child.hidden = child !== face;
    const img = face.querySelector('img[data-preview]');
    if (img && !img.hasAttribute('src')) img.src = img.dataset.preview;
    update(state);
  }
  function update(state) {
    state.counter.textContent = (state.index + 1) + ' / ' + state.items.length;
    state.play.hidden = state.items[state.index].type !== 'video';
    state.failure.hidden = true;
    state.fit.hidden = !state.play.hidden;
    state.fit.title = tr(state.wrap.classList.contains('fit') ? 'inline.restore' : 'inline.fit');
    state.fit.setAttribute('aria-label', state.fit.title);
  }
  function play(state, index, auto) {
    clearTimeout(timer);
    stop();
    select(state, index);
    const item = state.items[index];
    const video = el('video');
    const session = active = {state, video, auto};
    video.controls = video.playsInline = true;
    video.muted = video.defaultMuted = auto;
    video.setAttribute('aria-label', tr('dlg.viewAttachment', {index:index + 1}));
    if (item.poster) video.poster = item.poster;
    state.wrap.classList.add('playing');
    state.wrap.classList.toggle('sampling', auto);
    state.stop.hidden = false;
    state.tile.inert = true;
    state.play.hidden = true;
    state.wrap.append(video);

    function takeOver() {
      if (active !== session) return;
      state.hold = true;
      session.auto = false;
      clearTimeout(session.timeout);
      state.wrap.classList.remove('sampling');
    }
    function finish(failed = false) {
      if (active !== session || (!failed && !session.auto)) return;
      const manual = !session.auto;
      stop();
      if (failed && manual) state.failure.hidden = false;
      schedule();
    }
    // Native transport controls always win over the timed preview.
    for (const name of ['pointerdown','keydown','seeking','enterpictureinpicture']) {
      video.addEventListener(name, takeOver);
    }
    video.addEventListener('volumechange', () => { if (!video.muted) takeOver(); });
    video.addEventListener('pause', () => { if (!video.ended && !video.error) takeOver(); });
    video.addEventListener('ended', () => finish());
    video.addEventListener('timeupdate', () => { if (video.currentTime >= 15) finish(); });
    video.addEventListener('error', () => finish(true));
    // A slow or unavailable CDN must not monopolize the preview queue.
    if (auto) session.timeout = setTimeout(() => finish(true), 35000);
    else takeOver();
    if (!auto) video.focus({preventScroll:true});
    attachSource(video, item, () => finish(true), () => {
      if (active !== session) return;
      video.play().catch(err => {
        if (active !== session || err.name === 'AbortError') return;
        if (err.name === 'NotAllowedError' && !session.auto) return;
        finish(true);
      });
    });
  }

  function control(glyph, name, cls, action) {
    const btn = button('', action);
    btn.title = tr(name);
    btn.setAttribute('aria-label', btn.title);
    btn.className = 'inline-control ' + cls;
    btn.append(icon(glyph));
    return btn;
  }
  function create(post, heading) {
    const items = post._previews;
    const videos = [], counts = {image:0, video:0, still:0};
    const wrap = el('div', '', 'media inline-media');
    const tile = el('div', '', 'tile-viewport');
    tile.dataset.inline = '';
    const counter = el('small');
    counter.dataset.position = '';
    const state = {items, wrap, tile, videos, counter, index:0, next:0, hold:false};
    const move = delta => {
      if (active?.state === state) stop();
      state.hold = true;
      select(state, (state.index + delta + items.length) % items.length);
      schedule();
    };
    state.play = control('play','inline.play','inline-play', () => play(state, state.index, false));
    state.stop = control('close','inline.stop','inline-stop', () => {
      state.hold = true;
      stop();
      state.play.focus({preventScroll:true});
      schedule();
    });
    state.stop.hidden = true;
    state.fit = control('fullscreen','inline.fit','inline-fit', () => {
      state.hold = wrap.classList.toggle('fit');
      if (state.hold) window.LK_TILES?.release(wrap);
      else register(state);
      update(state);
    });
    state.failure = el('span', tr('inline.failed'), 'inline-error');
    state.failure.setAttribute('role','status');
    for (const [index, item] of items.entries()) {
      const isVideo = item.type === 'video';
      if (isVideo) videos.push(index);
      counts[item.type === 'video-thumbnail' ? 'still' : item.type]++;
      const face = isVideo ? el('span') : button('', () => openLightbox(items, index, post));
      face.className = 'tile-face';
      if (!isVideo) face.setAttribute('aria-label', tr('dlg.openMedia', {type:tr('dlg.typeImage'), index:index+1}));
      face.hidden = index !== 0;
      const url = isVideo ? item.poster : item.url;
      if (url) {
        const img = el('img');
        img.alt = tr('dlg.viewAttachment', {index:index + 1});
        img.decoding = 'async';
        img.onerror = () => img.replaceWith(icon(isVideo ? 'video' : 'image'));
        if (index) img.dataset.preview = url;
        else {
          img.loading = 'lazy';
          img.onload = () => {
            wrap.style.aspectRatio = img.naturalWidth + ' / ' + img.naturalHeight;
          };
          img.src = url;
        }
        face.append(img);
      }
      tile.append(face);
    }
    const summary = Object.entries(counts).filter(([,n]) => n)
      .map(([kind,n]) => tr('inline.' + kind + (n === 1 ? '' : 's'), {count:n})).join(' · ');
    heading.append(el('span', summary, 'media-summary'));
    wrap.append(tile, state.play, state.fit, state.stop, state.failure, el('span',tr('inline.muted'),'sample-label'));
    if (items.length > 1) {
      wrap.classList.add('gallery-preview');
      wrap.append(control('prev','dlg.prev','inline-prev', () => move(-1)),
        control('next','dlg.next','inline-next', () => move(1)), counter);
      tile.addEventListener('lk:face', e => { state.index = e.detail; update(state); });
      wrap.addEventListener('keydown', e => {
        if (e.target.closest('video') || !['ArrowLeft','ArrowRight'].includes(e.key)) return;
        e.preventDefault();
        const follow = e.target.closest('.tile-face,.inline-fit,.inline-play');
        move(e.key === 'ArrowRight' ? 1 : -1);
        if (follow) (state.play.hidden ? tile.children[state.index] : state.play).focus({preventScroll:true});
      });
      let touch;
      wrap.addEventListener('touchstart', e => {
        touch = e.touches.length === 1 && !e.target.closest('video,.inline-control') ? e.touches[0] : null;
      }, {passive:true});
      wrap.addEventListener('touchend', e => {
        if (!touch) return;
        const dx = e.changedTouches[0].clientX - touch.clientX;
        const dy = e.changedTouches[0].clientY - touch.clientY;
        touch = null;
        if (Math.abs(dx) > Math.max(48, Math.abs(dy) * 1.6)) {
          if (e.cancelable) e.preventDefault();
          move(dx < 0 ? 1 : -1);
        }
      }, {passive:false});
      wrap.addEventListener('touchcancel', () => { touch = null; });
      register(state);
    }
    update(state);
    if (videos.length) {
      states.set(wrap, state);
      observer?.observe(wrap);
    }
    return wrap;
  }
  function reset() {
    clearTimeout(timer);
    stop();
    observer?.disconnect();
    visible.clear();
  }
  return {create, label, reset};
}
