document.getElementById('year').textContent = new Date().getFullYear();

const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      revealObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.14 });
document.querySelectorAll('.reveal').forEach((el, i) => {
  el.style.transitionDelay = `${Math.min(i % 3, 2) * 100}ms`;
  revealObserver.observe(el);
});

const navLinks = [...document.querySelectorAll('.nav-link')];
const sections = ['home', 'identities', 'elsewhere'].map(id => document.getElementById(id));
const sectionObserver = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      navLinks.forEach(link => link.classList.toggle('active', link.getAttribute('href') === `#${entry.target.id}`));
    }
  });
}, { rootMargin: '-35% 0px -55% 0px' });
sections.forEach(section => sectionObserver.observe(section));

// Gentle 3D pointer tilt on large screens; caches layout rect and batches via rAF.
if (window.matchMedia('(pointer:fine)').matches && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.querySelectorAll('[data-tilt]').forEach(card => {
    let rect = null;
    let rafId = null;
    let nextX = 0;
    let nextY = 0;

    const updateRect = () => {
      rect = card.getBoundingClientRect();
    };

    card.addEventListener('pointerenter', updateRect, { passive: true });
    card.addEventListener('pointermove', event => {
      if (!rect) updateRect();
      nextX = (event.clientX - rect.left) / rect.width - 0.5;
      nextY = (event.clientY - rect.top) / rect.height - 0.5;
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        card.style.transform = `perspective(900px) rotateX(${nextY * -2.2}deg) rotateY(${nextX * 2.2}deg) translateY(-3px)`;
        rafId = null;
      });
    }, { passive: true });

    const clearRect = () => { rect = null; };
    window.addEventListener('resize', clearRect, { passive: true });
    window.addEventListener('scroll', clearRect, { passive: true });

    card.addEventListener('pointerleave', () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      rect = null;
      card.style.transform = '';
    }, { passive: true });
  });
}