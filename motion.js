// Motion for the whole site, in one place. Everything here is progressive: the
// page is complete without it, and all of it stands down for reduced motion.
//
//   reveals    [data-reveal] fades up · ="lines" headlines rise line by line out
//              of a mask · ="media" photos open from a mask while settling back
//   parallax   [data-parallax] drifts inside its frame as it crosses the screen
//   hero pin   reports how far the next section has covered the pinned hero
//   pointer    a small label ("View", "Open") follows the pointer over [data-cursor]

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const fine = matchMedia('(hover: hover) and (pointer: fine)');

// ---- Reveals -------------------------------------------------------------------
// Split a headline into its rendered lines so each can rise on its own. Once it
// has played, the plain text goes back, so it re-wraps normally on resize.
function splitLines(el) {
  const text = el.dataset.text ?? (el.dataset.text = el.textContent.trim().replace(/\s+/g, ' '));
  el.textContent = '';
  const words = text.split(' ').map(w => Object.assign(document.createElement('span'), { textContent: w }));
  words.forEach(w => { w.style.whiteSpace = 'nowrap'; });
  words.forEach((w, i) => { el.append(w); if (i < words.length - 1) el.append(' '); });
  const lines = [];
  let top = null;
  for (const w of words) {
    if (top === null || Math.abs(w.offsetTop - top) > 4) { lines.push([]); top = w.offsetTop; }
    lines.at(-1).push(w.textContent);
  }
  el.textContent = '';
  el.setAttribute('aria-label', text);
  lines.forEach((words, i) => {
    const line = Object.assign(document.createElement('span'), { className: 'line' });
    line.setAttribute('aria-hidden', 'true');
    const inner = Object.assign(document.createElement('span'), { textContent: words.join(' ') });
    inner.style.setProperty('--i', i);
    line.append(inner); el.append(line);
  });
  el.classList.add('is-split');
  return lines.length;
}
function unsplit(el) {
  if (!el.classList.contains('is-split')) return;
  el.textContent = el.dataset.text; el.removeAttribute('aria-label'); el.classList.remove('is-split');
}

// A masked photo starts fully clipped, and a fully clipped element never counts as
// "on screen". So a media reveal is watched through its parent, which isn't clipped.
const watched = el => (el.dataset.reveal === 'media' ? el.parentElement : el);
const proxied = new WeakMap();   // watched element -> the reveals it stands for

const observers = new Map();   // scroll root -> IntersectionObserver
function observerFor(root) {
  if (!observers.has(root)) observers.set(root, new IntersectionObserver(entries => {
    // Things arriving together come in one after another, left to right, top to bottom.
    const arriving = entries.filter(e => e.isIntersecting)
      .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left);
    arriving.forEach(e => observers.get(root).unobserve(e.target));
    arriving.flatMap(e => proxied.get(e.target) ?? [e.target]).forEach((el, i) => {
      if (el.dataset.stagger !== undefined) el.style.setProperty('--d', `${i * 110}ms`);
      if (el.dataset.reveal === 'lines') {
        const n = splitLines(el);
        requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-in')));
        setTimeout(() => unsplit(el), 1400 + n * 95 + (parseFloat(getComputedStyle(el).getPropertyValue('--d')) || 0) * 1000);
      } else el.classList.add('is-in');
    });
  }, { root, rootMargin: '0px 0px -8% 0px', threshold: .08 }));
  return observers.get(root);
}

/** Watch every [data-reveal] inside `scope`. `root` is the scrolling box (null = the page). */
export function observeReveals(scope = document, root = null) {
  const items = [...scope.querySelectorAll('[data-reveal]:not(.is-in)')];
  if (scope instanceof Element && scope.matches('[data-reveal]:not(.is-in)')) items.push(scope);
  if (reduced.matches) return items.forEach(el => el.classList.add('is-in'));
  const io = observerFor(root);
  items.forEach(el => {
    const target = watched(el);
    if (target !== el) proxied.set(target, [...(proxied.get(target) ?? []), el]);
    io.observe(target);
  });
}

// ---- Parallax ---------------------------------------------------------------------
// Each element drifts by (distance of its frame from the screen's middle) × factor,
// capped by the spare height it has inside the frame.
const drifting = new Set();
const driftIO = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? drifting.add(e.target) : drifting.delete(e.target)), { rootMargin: '20% 0px' });
export function observeParallax(scope = document) {
  if (reduced.matches) return;
  scope.querySelectorAll('[data-parallax]').forEach(el => driftIO.observe(el));
  schedule();
}
function drift() {
  const mid = innerHeight / 2;
  for (const el of drifting) {
    const frame = el.parentElement.getBoundingClientRect();
    const spare = (el.offsetHeight - frame.height) / 2;
    const y = Math.max(-spare, Math.min(spare, (frame.top + frame.height / 2 - mid) * -(parseFloat(el.dataset.parallax) || .1)));
    el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
  }
}

// ---- Pinned hero --------------------------------------------------------------------
const hero = document.querySelector('.hero');
let covered = false;
function heroProgress() {
  if (!hero) return;
  const p = reduced.matches ? 0 : Math.max(0, Math.min(1, scrollY / hero.offsetHeight));
  hero.style.setProperty('--p', p.toFixed(3));
  const now = scrollY >= hero.offsetHeight - 2;
  if (now !== covered) { covered = now; dispatchEvent(new CustomEvent('hero:covered', { detail: covered })); }
}

let ticking = false;
function schedule() { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; heroProgress(); drift(); }); } }

// ---- Pointer label ---------------------------------------------------------------------
function initPointer() {
  if (!fine.matches || reduced.matches) return;
  const label = Object.assign(document.createElement('div'), { className: 'cursor-label' });
  label.setAttribute('aria-hidden', 'true');
  document.body.append(label);
  let x = 0, y = 0, tx = 0, ty = 0, raf = 0, on = false;
  const follow = () => {
    x += (tx - x) * .2; y += (ty - y) * .2;
    label.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    raf = on || Math.abs(tx - x) + Math.abs(ty - y) > .5 ? requestAnimationFrame(follow) : 0;
  };
  const set = target => {
    const host = target?.closest?.('[data-cursor]');
    const next = !!host;
    if (next) label.textContent = host.dataset.cursor;
    if (next && !on) { x = tx; y = ty; }
    if (next !== on) { on = next; label.classList.toggle('is-on', on); }
    if (on && !raf) raf = requestAnimationFrame(follow);
  };
  addEventListener('pointermove', e => { tx = e.clientX; ty = e.clientY; set(e.target); }, { passive: true });
  addEventListener('scroll', () => set(document.elementFromPoint(tx, ty)), { passive: true, capture: true });
  document.addEventListener('pointerleave', () => set(null));
  addEventListener('pointerdown', () => { label.classList.remove('is-on'); on = false; });
}

export function initMotion() {
  // Headlines are measured into lines, so wait for the real fonts.
  (document.fonts?.ready ?? Promise.resolve()).then(() => observeReveals());
  observeParallax();
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  heroProgress();
  initPointer();
}
