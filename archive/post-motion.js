/* Animate only a detail dialog. The interactive original never leaves the top layer. */
let settlePost;
function animatePost(dialog, closing, done) {
  settlePost?.();
  const theme = document.documentElement.dataset.theme;
  if (reducedMotion() || !dialog.animate || !['metro','fluent'].includes(theme)) return false;
  const animations = [];
  let layer;
  const finish = () => {
    if (settlePost !== finish) return;
    settlePost = null;
    window.removeEventListener('resize', finish);
    dialog.removeEventListener('pointerdown', finish, true);
    dialog.removeEventListener('scroll', finish);
    observer.disconnect();
    layer?.remove();
    dialog.classList.remove('sliced');
    dialog.style.removeProperty('transform-origin');
    for (const animation of animations) animation.cancel();
    done?.();
  };
  const observer = new MutationObserver(finish);
  observer.observe(document.documentElement, {attributes:true, attributeFilter:['data-theme','data-still']});
  settlePost = finish;
  window.addEventListener('resize', finish);
  if (!closing) {
    dialog.addEventListener('pointerdown', finish, true);
    dialog.addEventListener('scroll', finish);
  }
  function run(target, frames, duration, delay=0) {
    animations.push(target.animate(closing ? frames.reverse() : frames, {
      duration, delay, fill:'both',
      easing: closing ? 'cubic-bezier(.48,0,.86,.4)' : 'cubic-bezier(.13,.76,.19,1)'
    }));
  }
  if (theme === 'fluent') {
    const r = dialog.getBoundingClientRect();
    const source = lastTriggerCard?.getBoundingClientRect();
    const distance = (axis, size) => source ? Math.min(90,Math.max(-90,
      (source[axis]+source[size]/2)-(r[axis]+r[size]/2))) : 0;
    const dx = distance('left','width'), dy = distance('top','height') || 42;
    dialog.style.transformOrigin = (50+dx/3)+'% '+(50+dy/3)+'%';
    run(dialog,[{opacity:0,transform:'translate('+dx+'px,'+dy+'px) scale(.86)',clipPath:'inset(8% 6% round 28px)'},
      {opacity:1,transform:'none',clipPath:'inset(0% 0% round 10px)'}],closing?235:385);
    for (const [i,node] of [...dialog.children].entries()) {
      run(node,[{opacity:0,transform:'translateY(22px)'},{opacity:1,transform:'none'}],
        closing?150:290,closing?25*(1-i):45+i*48);
    }
  } else {
    // Build a small grid of inert, clipped fragments of the actual post.
    // Bound the number of copies for long threads and compact viewports.
    const r = dialog.getBoundingClientRect();
    const style = getComputedStyle(dialog);
    const w = dialog.clientWidth, h = dialog.clientHeight;
    const budget = Math.min(28,Math.max(6,Math.floor(2100/(1+dialog.querySelectorAll('*').length))));
    const edge = Math.max(116, Math.ceil(Math.sqrt(w*h/budget)));
    const cols = Math.max(1, Math.min(budget, Math.round(w/edge)));
    const rows = Math.max(1, Math.min(Math.floor(budget/cols), Math.round(h/edge)));
    const origin = el('div','','post-fragment');
    Object.assign(origin.style,{width:w+'px',padding:style.padding,minHeight:h+'px',background:style.backgroundColor});
    for (const child of dialog.children) origin.append(child.cloneNode(true));
    for (const node of origin.querySelectorAll('[id]')) node.removeAttribute('id');
    layer = el('div','','post-mosaic');
    layer.inert = true;
    layer.setAttribute('aria-hidden','true');
    Object.assign(layer.style,{left:(r.left+dialog.clientLeft)+'px',top:(r.top+dialog.clientTop)+'px',width:w+'px',height:h+'px'});
    const wave = Math.random()*Math.PI*2, ax=Math.cos(wave), ay=Math.sin(wave);
    for (let row=0;row<rows;row++) {
      for (let col=0;col<cols;col++) {
        const x = Math.round(col*w/cols), y = Math.round(row*h/rows);
        const cell = el('div','','post-cell');
        Object.assign(cell.style,{left:x+'px',top:y+'px',
          width:(Math.round((col+1)*w/cols)-x)+'px',height:(Math.round((row+1)*h/rows)-y)+'px'});
        const content = origin.cloneNode(true);
        content.style.left = -x+'px';
        content.style.top = (-y-dialog.scrollTop)+'px';
        cell.append(content);
        layer.append(cell);
        const a = Math.floor(Math.random()*8)*Math.PI/4;
        const dx = Math.round(Math.cos(a)), dy = Math.round(Math.sin(a));
        const offset = ((col+.5)/cols-.5)*ax+((row+.5)/rows-.5)*ay;
        const progress = (offset/(Math.abs(ax)+Math.abs(ay)))+.5;
        const delay = (closing?1-progress:progress)*(closing?125:175) + ((col+row)%2)*42 + Math.random()*35;
        const transform = 'perspective(600px) translate('+dx*26+'%,'+dy*26+'%) rotate3d('+dy+','+(-dx)+',0,83deg) scale(.78)';
        run(cell,[{opacity:0,transform},{opacity:1,transform:'none'}],closing?180:265,delay);
      }
    }
    dialog.append(layer);
    dialog.classList.add('sliced');
  }
  Promise.all(animations.map(anim=>anim.finished)).then(finish,finish);
  return true;
}
