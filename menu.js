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
const bar = header.querySelector('.bar');
const overflow = header.querySelector('#header-links');
const links = Array.from(overflow.querySelectorAll('a'));
const widthOf = element => element.getBoundingClientRect().width;

function fitNavigation() {
  const focused = document.activeElement;
  const wasOpen = toggle.getAttribute('aria-expanded') === 'true';
  if (!compact.matches) {
    // Restore the original desktop grouping and spacing.
    if (links[0].parentElement !== overflow) overflow.append(...links);
    closeMenu();
    if (focused === toggle) links[0].focus({ preventScroll: true });
    else if (links.includes(focused) && focused !== document.activeElement)
      focused.focus({ preventScroll: true });
    return;
  }

  // Measure the actual inline labels together, before reserving menu space.
  // Move the existing anchors so there is only one tab stop per destination.
  toggle.before(...links);
  toggle.hidden = false;
  const gap = parseFloat(getComputedStyle(bar).columnGap);
  const anchors = Array.from(bar.querySelectorAll(':scope > a'));
  const widths = anchors.map(widthOf);
  const available = widthOf(bar);
  let used = widths.reduce((sum, width) => sum + width, 0) + gap * (widths.length - 1);
  let visible = links.length;
  if (used > available) {
    used += gap + widthOf(toggle);
    while (visible && used > available) {
      used -= widths.pop() + gap;
      visible--;
    }
    overflow.append(...links.slice(visible));
  }
  toggle.hidden = visible === links.length;
  if (toggle.hidden) closeMenu();

  if (focused === toggle && toggle.hidden) links[0].focus({ preventScroll: true });
  else if (links.includes(focused)) {
    const target = !wasOpen && overflow.contains(focused) ? toggle : focused;
    target.focus({ preventScroll: true });
  }
}

header.classList.add('menu-ready');
fitNavigation();
new ResizeObserver(fitNavigation).observe(bar);
document.fonts.ready.then(fitNavigation);
window.addEventListener('pageshow', () => {
  closeMenu();
  fitNavigation();
});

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
