const header = document.querySelector('.masthead');
const toggle = header.querySelector('.menu-toggle');
const compact = window.matchMedia('(max-width: 760px)');

// Ignore tiny direction changes and elastic scrolling at the ends of the page.
let lastY = 0;
function trackHeader() {
  const y = Math.max(0, Math.min(window.scrollY, document.documentElement.scrollHeight - window.innerHeight));
  const pinned = y <= 8 || toggle.getAttribute('aria-expanded') === 'true';
  header.classList.toggle('is-scrolled', y > 8);
  if (!pinned && Math.abs(y - lastY) < 4) return;
  header.classList.toggle('is-hidden', !pinned && y > lastY);
  lastY = y;
}
window.addEventListener('scroll', trackHeader, { passive: true });
header.addEventListener('focusin', () => header.classList.remove('is-hidden'));

function closeMenu(returnFocus = false) {
  toggle.setAttribute('aria-expanded', 'false');
  if (returnFocus) toggle.focus();
}

toggle.addEventListener('click', () => {
  const expanded = toggle.getAttribute('aria-expanded') === 'true';
  toggle.setAttribute('aria-expanded', String(!expanded));
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
    closeMenu(true);
  }
});
document.addEventListener('pointerdown', event => {
  if (!header.contains(event.target)) closeMenu();
});
header.addEventListener('focusout', event => {
  if (event.relatedTarget && !header.contains(event.relatedTarget)) closeMenu();
});
compact.addEventListener('change', () => closeMenu());
window.addEventListener('pageshow', () => closeMenu());
header.classList.add('menu-ready');

// Keep the introduction visible even if scripting or motion is disabled.
const story = document.querySelector('.brand-story');
if (story && 'IntersectionObserver' in window &&
    window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio < 0.15) return;
    observer.disconnect();
    story.classList.add('entered');
  }, { threshold: 0.15 });
  observer.observe(story);
}
