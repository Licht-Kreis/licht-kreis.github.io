/* Shared by every page. Apply the stored theme before loading styles. */
(() => {
  'use strict';
  const root = document.documentElement;
  const themes = ['metro', 'fluent'];
  const effects = ['slide', 'turnstile'];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const read = (key, choices) => {
    try {
      const value = localStorage.getItem(key);
      if (choices.includes(value)) return value;
      if (key === 'lk-theme' && value !== null) localStorage.removeItem(key);
    } catch { /* Private browsing can disallow storage. */ }
    return choices[0];
  };
  let theme = read('lk-theme', themes);
  let effect = read('lk-effect', effects);
  let paused = read('lk-paused', ['0', '1']) === '1';
  const still = () => paused || reduce.matches;
  root.dataset.theme = theme;
  root.dataset.still = String(still());

  // A single staggered scheduler for the home shortcuts and gallery previews.
  const visible = new Set();
  const records = new WeakMap();
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (observing && isIntersecting && target.isConnected && records.has(target)) {
        visible.add(target);
      } else {
        visible.delete(target);
        if (active?.target === target) active.cancel();
      }
    }
    schedule();
  }, { threshold: 0.15 }) : null;
  let observing = !still();
  function syncMotion() {
    if (!observer || observing === !still()) return;
    observing = !still();
    observer.disconnect();
    visible.clear();
    if (observing) {
      for (const tile of document.querySelectorAll('.tile-viewport')) {
        if (records.has(tile)) observer.observe(tile);
      }
    }
  }
  let timer;
  let active = null;
  let previous;
  const blocked = () => still() || document.hidden || document.querySelector('dialog[open]');
  function schedule(delay = 2600) {
    if (timer || active || blocked() || !visible.size) return;
    timer = setTimeout(tick, delay);
  }
  function stop() {
    clearTimeout(timer);
    timer = null;
    active?.cancel();
  }
  function register(tile, index = 0) {
    if (!observer || !tile.animate || tile.children.length < 2 || records.has(tile)) return;
    records.set(tile, { index, direction: -1 });
    if (!still()) observer.observe(tile);
  }
  function release(container) {
    for (const tile of container.querySelectorAll('.tile-viewport')) {
      observer?.unobserve(tile);
      visible.delete(tile);
      records.delete(tile);
      if (active?.target === tile) active.cancel();
      if (previous === tile) previous = null;
    }
  }
  function tick() {
    timer = null;
    if (blocked()) return;
    // Round robin, independent of the order in which images finished loading.
    const tiles = [...visible];
    const start = tiles.indexOf(previous) + 1;
    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[(start + i) % tiles.length];
      const container = tile.closest('.card, .shortcut');
      if (!tile.isConnected || container?.matches(':focus-within') ||
          (matchMedia('(hover:hover)').matches && container?.matches(':hover'))) continue;
      const state = records.get(tile);
      const next = (state.index + 1) % tile.children.length;
      const face = tile.children[next];
      // Only request a secondary poster when it is actually due on screen.
      const image = face.querySelector('img[data-preview]');
      if (image) {
        if (!image.hasAttribute('src')) image.src = image.dataset.preview;
        if (!image.complete) continue;
        if (!image.naturalWidth && !tile.hasAttribute('data-inline')) {
          face.remove();
          if (next < state.index) state.index--;
          const counter = tile.parentElement.querySelector('[data-position]');
          if (counter) counter.textContent = (state.index + 1) + ' / ' + tile.children.length;
          if (tile.children.length < 2) release(container);
          continue;
        }
      }
      previous = tile;
      turn(tile, state, next);
      return;
    }
    schedule(1300);
  }

  function frames(direction, incoming, size) {
    const horizontal = direction < 2;
    const sign = direction % 2 ? -1 : 1;
    const steps = incoming ? [-1, 0] : [0, 1];
    if (effect === 'slide') {
      return steps.map(n => ({
        transform: 'translate' + (horizontal ? 'X' : 'Y') + '(' + (n * sign * 100) + '%)'
      }));
    }
    // Adjacent faces share a rotating edge, even on wide or portrait tiles.
    const axis = horizontal ? 'Y' : 'X';
    const depth = size / 2;
    return steps.map(n => {
      const angle = n * sign * (horizontal ? 90 : -90);
      return {
        transform: `perspective(${size * 3}px) translateZ(-${depth}px) rotate${axis}(${angle}deg) translateZ(${depth}px)`,
        filter: n ? 'brightness(.43)' : 'brightness(1)'
      };
    });
  }

  function turn(tile, state, next) {
    const from = tile.children[state.index];
    const to = tile.children[next];
    // All four directions are possible; avoid repeating the last one on this tile.
    const direction = state.direction < 0 ? Math.floor(Math.random() * 4)
      : (state.direction + 1 + Math.floor(Math.random() * 3)) % 4;
    const size = direction < 2 ? tile.clientWidth : tile.clientHeight;
    const options = effect === 'slide'
      ? { duration: 620, easing: 'cubic-bezier(.19,.75,.21,1)' }
      : { duration: 830, easing: 'cubic-bezier(.35,.07,.13,1)' };
    to.hidden = false;
    const pair = [
      from.animate(frames(direction, false, size), options),
      to.animate(frames(direction, true, size), options)
    ];
    function settle(commit) {
      if (active?.target !== tile) return;
      active = null;
      for (const animation of pair) animation.cancel();
      from.hidden = commit;
      to.hidden = !commit;
      if (commit) {
        state.index = next;
        state.direction = direction;
        tile.dispatchEvent(new CustomEvent('lk:face', {detail:next}));
        const count = tile.parentElement.querySelector('[data-position]');
        if (count) count.textContent = (next + 1) + ' / ' + tile.children.length;
      }
      if (commit) schedule(visible.size === 1 ? 5200 : 2400);
    }
    active = { target: tile, cancel: () => settle(false) };
    pair[0].onfinish = () => settle(true);
  }
  window.LK_TILES = { register, release };
  function holdFocusedTile(event) {
    if (active && event.target.closest?.('.shortcut, .card')?.contains(active.target)) {
      active.cancel();
      schedule();
    }
  }
  document.addEventListener('focusin', holdFocusedTile);
  document.addEventListener('pointerover', holdFocusedTile);
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : schedule());
  document.addEventListener('lk:dialog', () => blocked() ? stop() : schedule());

  document.addEventListener('DOMContentLoaded', () => {
    for (const font of document.querySelectorAll('link[data-font]')) font.media = 'all';
    const tr = key => window.LK_I18N?.t('ui.' + key) || key;
    const trigger = document.querySelector('.appearance-trigger');
    const menu = document.createElement('div');
    menu.hidden = true;
    menu.id = 'appearance';
    menu.innerHTML = `
      <fieldset><legend data-i18n="ui.theme">Theme</legend>
        <label><input type="radio" name="theme" value="metro"><span><i class="sample metro"></i>Metro</span></label>
        <label><input type="radio" name="theme" value="fluent"><span><i class="sample fluent"></i>Fluent</span></label>
      </fieldset>
      <fieldset><legend data-i18n="ui.effect">Tile animation</legend>
        <label><input type="radio" name="effect" value="slide"><span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h13M12 3l4 4-4 4m9 6H8m4 4-4-4 4-4"/></svg>
          <span data-i18n="ui.slide">Slide</span></span></label>
        <label><input type="radio" name="effect" value="turnstile"><span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/></svg>
          <span data-i18n="ui.turnstile">Turnstile</span></span></label>
      </fieldset>
      <button type="button" class="pause-motion"></button>
      <p data-i18n="ui.reduce" hidden></p>`;
    trigger.after(menu);
    trigger.hidden = false;
    function toggle(open) {
      menu.hidden = !open;
      trigger.setAttribute('aria-expanded', String(open));
    }
    trigger.onclick = () => toggle(menu.hidden);
    document.addEventListener('pointerdown', e => {
      if (!menu.contains(e.target) && !trigger.contains(e.target)) toggle(false);
    });
    document.addEventListener('focusin', e => {
      if (!menu.contains(e.target) && e.target !== trigger) toggle(false);
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !menu.hidden) {
        toggle(false);
        trigger.focus();
      }
    });

    const controls = document.querySelectorAll('.pause-motion');
    function update() {
      root.dataset.theme = theme;
      root.dataset.still = String(still());
      document.querySelector('meta[name="theme-color"]').content = theme === 'metro' ? '#001922' : '#090a0c';
      trigger.setAttribute('aria-label', tr('appearance'));
      menu.querySelector('p').hidden = !reduce.matches;
      for (const choice of menu.querySelectorAll('input')) {
        choice.checked = choice.value === (choice.name === 'theme' ? theme : effect);
      }
      for (const button of controls) {
        button.hidden = reduce.matches;
        const path = paused ? 'M6 3v18l14-9z' : 'M6 4h4v16H6zM14 4h4v16h-4z';
        button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
        button.append(tr(paused ? 'play' : 'pause'));
      }
      stop();
      syncMotion();
      schedule(1100);
    }
    function save(key, value) {
      try { localStorage.setItem('lk-' + key, value); } catch { /* Session only. */ }
      update();
    }
    for (const button of controls) button.onclick = () => {
      paused = !paused;
      save('paused', paused ? '1' : '0');
    };
    menu.onchange = ({ target }) => {
      if (target.name === 'theme' && themes.includes(target.value)) theme = target.value;
      else if (target.name === 'effect' && effects.includes(target.value)) effect = target.value;
      else return;
      save(target.name, target.value);
    };
    function reload() {
      theme = read('lk-theme', themes);
      effect = read('lk-effect', effects);
      paused = read('lk-paused', ['0', '1']) === '1';
      update();
    }
    window.addEventListener('storage', e => {
      if (!e.key || ['lk-theme','lk-effect','lk-paused'].includes(e.key)) reload();
    });
    window.addEventListener('pageshow', e => { if (e.persisted) reload(); });
    reduce.addEventListener('change', update);
    document.addEventListener('lk:langchange', update);
    window.LK_I18N?.applyDom(menu);
    update();
  });
})();

// Use document transitions for same-origin links and browser Back/Forward.
// Native navigation keeps scroll restoration, keyboard links and new tabs intact.
(() => {
  const root = document.documentElement;
  const depth = url => new URL(url).pathname.split('/').filter(p => p && p !== 'index.html').length;
  // The archive sends no referrer. Carry only route depth through same-tab navigation.
  function enter() {
    if (root.dataset.still === 'true') return;
    root.dataset.enter = 'true';
    setTimeout(() => delete root.dataset.enter, 600);
  }
  window.addEventListener('pageswap', event => {
    event.viewTransition?.ready.catch(() => {});
    try { sessionStorage.setItem('lk-route', JSON.stringify([depth(location.href), Date.now()])); } catch {}
  });
  window.addEventListener('pagereveal', event => {
    const from = window.navigation?.activation?.from?.url || document.referrer;
    let previous = from ? depth(from) : 0;
    try {
      const [level, time] = JSON.parse(sessionStorage.getItem('lk-route') || '[]');
      sessionStorage.removeItem('lk-route');
      if (Date.now() - time < 15000) previous = level;
    } catch {}
    root.dataset.direction = previous > depth(location.href) ? 'back' : 'forward';
    const transition = event.viewTransition;
    if (!transition) {
      if (from || previous) enter();
      return;
    }
    // A late stylesheet or a browser snapshot timeout can cancel native motion.
    transition.ready.catch(enter);
    if (root.dataset.still === 'true') transition.skipTransition();
  });
  if (!('onpagereveal' in window) && document.referrer.startsWith(location.origin + '/')) {
    enter();
    root.dataset.direction = depth(document.referrer) > depth(location.href) ? 'back' : 'forward';
  }
})();
