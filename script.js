document.getElementById('year').textContent = new Date().getFullYear();

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const links = [...document.querySelectorAll('.nav-link[href^="#"]')];
const sections = [document.querySelector('.start'), ...links.slice(1).map(a => document.querySelector(a.hash))];
let currentSection = -1;
function highlightSection() {
  const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 3;
  let index = 0;
  sections.forEach((section, i) => {
    if (atEnd || section.getBoundingClientRect().top <= innerHeight * 0.4) index = i;
  });
  if (currentSection === index) return;
  currentSection = index;
  links.forEach((link, i) => {
    link.classList.toggle('active', i === index);
    if (i === index) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}
highlightSection();
let highlighting = false;
window.addEventListener('scroll', () => {
  if (highlighting) return;
  highlighting = true;
  requestAnimationFrame(() => {
    highlightSection();
    highlighting = false;
  });
}, { passive: true });
window.addEventListener('resize', highlightSection);
document.addEventListener('lk:langchange', highlightSection);

if ('IntersectionObserver' in window && !reduced.matches && document.documentElement.dataset.still !== 'true') {
  const reveal = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.classList.add('visible');
      reveal.unobserve(target);
    }
  });
  document.querySelectorAll('.reveal').forEach(el => reveal.observe(el));
  document.documentElement.classList.add('revealing');
}

// Keep the alternate faces in sync with the actual social accounts.
for (const anchor of document.querySelectorAll('.shortcut[href^="#"]')) {
  const services = anchor.querySelector('.services');
  for (const icon of document.querySelectorAll(anchor.hash + ' .social-icon img')) {
    services.append(icon.cloneNode());
  }
}
for (const tile of document.querySelectorAll('.shortcut:not(.transmissions) .tile-viewport')) {
  window.LK_TILES?.register(tile);
}

// Pages supplies a compact index. A plain source checkout also runs without a build.
async function initArchiveTile() {
  const anchor = document.querySelector('.transmissions');
  try {
    const response = await fetch(anchor.dataset.source);
    if (!response.ok) return;
    const snapshot = await response.json();
    const post = snapshot.posts?.[0];
    if (!post) return;
    const count = Object.keys(snapshot.rss_health || snapshot.channels || {}).length;
    function translate() {
      if (count && window.LK_I18N) {
        document.getElementById('feed-count').textContent = LK_I18N.t('ui.channels', { count });
      }
    }
    translate();
    document.addEventListener('lk:langchange', translate);
    document.getElementById('latest-channel').textContent = post.author || post.channel;
    document.getElementById('latest-title').textContent = (post.text || post.title || '').slice(0, 140);
    window.LK_TILES?.register(anchor.querySelector('.tile-viewport'));
  } catch { /* The archive remains a normal navigation link when disconnected. */ }
}
initArchiveTile();

// One pointer sample per frame. Metro keeps its flat tile surface.
for (const card of document.querySelectorAll('.identity-card')) {
  let frame;
  card.addEventListener('pointermove', ({ clientX, clientY, pointerType }) => {
    const { theme, still } = document.documentElement.dataset;
    if (frame || pointerType !== 'mouse' || theme === 'metro' || still === 'true') return;
    frame = requestAnimationFrame(() => {
      const { left, top, width, height } = card.getBoundingClientRect();
      card.style.setProperty('--tilt-x', (0.5 - (clientY - top) / height) * 2 + 'deg');
      card.style.setProperty('--tilt-y', ((clientX - left) / width - 0.5) * 2 + 'deg');
      frame = null;
    });
  }, { passive: true });
}
