// One delegated listener. Only the card under the mouse is measured and animated.
function installCardTilt(gallery, selector) {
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
    if (e.pointerType!=='mouse' || e.buttons || motion.matches || document.documentElement.dataset.still === 'true' ||
        !['metro','fluent'].includes(document.documentElement.dataset.theme)) return leave();
    const next = e.target.closest(selector);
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
