// Motion for the whole site, in one place. Everything here is progressive: the
// page is complete without it, and all of it stands down for reduced motion.
//
//   reveals     [data-reveal] fades up · ="lines" headlines rise line by line out
//               of a mask · ="media" photos open from a mask while settling back
//   grid build  project tiles travel into place with the scroll, a few at a time,
//               rest as an aligned grid, then leave the top the same way
//   hero pin    reports how far the next section has covered the pinned hero
//   pointer     a small label ("View", "Open") follows the pointer over [data-cursor]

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

// ---- Grid build ---------------------------------------------------------------------
// Each tile's place in the grid is fixed; only where it is *drawn* moves.
//
// Home ("ahead"): the tiles and their section's background travel separately.
//   in    The tiles come up faster than the page, overtake the edge of their own
//         section and float over the hero at different heights while the background
//         and the headline rise behind them. Column by column they lock into the
//         grid, and all are home once the section fills the screen.
//   out   The mirror image. As the next section's edge comes up, the tiles slow to a
//         float and that section's background rises past them; then, column by
//         column, they leave off the top faster than the page. A tile above the next
//         section's headline never floats down over it: it stops just clear of the
//         words and rides up with them. All are gone once that section fills the screen.
//   Either way a tile never moves backwards: each path only ever goes up the screen.
// Portfolio ("rows"): there is no section to get ahead of, so each row's tiles hang
//   back by different amounts and catch up one after another, and run ahead in the
//   same column order as they leave the top.
const LAG = [0, .62, .28, .9, .45, .75];        // rows: which column goes first, which last
const FLOAT = [.28, 1, .45, .8, .3, .9];        // ahead: how far a column travels before it floats
const WAIT = [0, .6, .25, 1, .4, .8];           // ahead: which column moves first, which last
const DRIFT = .08;                              // floating tiles still creep up at 8% of scroll speed
const RISE = .55;                               // in: the rise from below is over by this point
const PART = .45, GONE = .95;                    // out: tiles start to leave / have all left (screens scrolled)
const grids = new Map();
const clamp01 = x => Math.max(0, Math.min(1, x));
const easeOut = t => 1 - (1 - t) ** 3;
const easeIn = t => t * t;

// Who moves the tiles. The page scrolls on the browser's own thread; a script that
// repositions tiles hears about it a frame late, so a tile meant to hold still shakes
// by one frame of scroll. Where the browser can tie an animation to the scroll itself
// (a view timeline) the paths below are handed over as keyframes and it keeps the two
// in step. Elsewhere the script sets each frame as before.
const threaded = typeof ViewTimeline === 'function' && CSS.supports('animation-timeline: view()');
const running = new Map();                      // tile -> its scroll-linked animation
let composing = false;
function recompose() {
  if (composing) return;
  composing = true; requestAnimationFrame(() => { composing = false; compose(); });
}
const sizes = threaded ? new ResizeObserver(recompose) : null;

// ahead: true on a grid whose section slides up over the one before it.
export function observeBuild(grid, { ahead = false } = {}) {
  if (reduced.matches || !grid) return;
  const fold = ahead ? grid.closest('section') : null;
  grids.set(grid, fold);
  if (threaded) { sizes.observe(grid); if (fold) sizes.observe(fold); recompose(); } else schedule();
}

// A tile easing between the page's speed and a near-still float: how far it has
// travelled after x screens of scroll, if it floats once it has gone `depth`.
function easeToFloat(x, vh, depth) {
  const hold = 2 * depth / (vh * (1 + DRIFT));                // where the easing ends
  return x <= hold ? vh * (x - (1 - DRIFT) * x * x / (2 * hold)) : depth + DRIFT * vh * (x - hold);
}

// in: how far from its resting place a tile in column c is drawn (negative = above).
// u is the section's top edge as a fraction of the screen: 1 at the bottom, 0 at the
// top. g is how far below that edge the grid starts. Worked out as the tile's place
// on screen, D, then turned into an offset from rest.
function inOffset(u, vh, g, c) {
  const room = vh - g;
  if (room < 140) return 0;                                   // no space to float in
  const depth = FLOAT[c % FLOAT.length] * Math.min(vh * .17, room * .4);
  let D = g + easeToFloat(u, vh, depth);                      // lock (u near 0) and float
  if (u > RISE) {                                             // rise: from a staggered start below the screen
    const from = vh + WAIT[c % WAIT.length] * vh * .3;
    D += (from - (g + easeToFloat(1, vh, depth))) * ((u - RISE) / (1 - RISE)) ** 2;
  }
  return D - (u * vh + g);
}

// out: the same, once the section's bottom edge is on screen (positive = below rest,
// i.e. still on screen after its place has gone). t is how many screens that edge has
// risen from the bottom. start is where the last row rests when the edge first shows,
// h its height; every row shares its column's offset, so the grid stays in one piece.
// limit is the furthest below rest the column may be drawn (see headlineLimits).
function outOffset(t, vh, start, h, c, limit = Infinity) {
  if (t <= 0) return 0;
  const depth = FLOAT[c % FLOAT.length] * vh * .17, x = Math.min(t, GONE);
  let moved = easeToFloat(x, vh, depth);                      // slow down, then float
  if (x > PART) {                                             // leave: off the top, staggered
    const total = start + h + 90 + WAIT[c % WAIT.length] * vh * .3;   // 90: its shadow goes with it
    moved += Math.max(0, total - easeToFloat(GONE, vh, depth)) * ((x - PART) / (GONE - PART)) ** 2;
  }
  return softMin(vh * t - moved, limit);
}

// The smaller of two paths, rounded off where they cross so a tile doesn't jerk.
function softMin(a, b) {
  if (b === Infinity) return a;
  const k = Math.min(70, b * .8), near = Math.max(0, k - Math.abs(a - b));
  return Math.min(a, b) - (k ? near * near / (4 * k) : 0);
}

// For each column, how far below rest it can be drawn before its last tile would touch
// the next section's headline. Columns that don't pass over the headline have no limit.
const HEAD_GAP = 14;
function headlineLimits(fold, grid, tiles, lefts, last) {
  const next = fold.nextElementSibling, head = next?.querySelector('h2');
  if (!head) return lefts.map(() => Infinity);
  const box = grid.getBoundingClientRect(), words = head.getBoundingClientRect();
  const below = fold.getBoundingClientRect().bottom - (box.top + last.offsetTop + last.offsetHeight);
  const limit = Math.max(0, below + words.top - next.getBoundingClientRect().top - HEAD_GAP);
  return lefts.map(left => {
    const width = tiles.find(t => t.offsetLeft === left).offsetWidth;
    const over = box.left + left < words.right && box.left + left + width > words.left;
    return over ? limit : Infinity;
  });
}

// rows: the offset of a tile whose resting place has its top edge at `top` on screen.
function rowOffset(top, h, vh, far, c) {
  const lag = LAG[c % LAG.length], bottom = top + h;
  // 0 as its top reaches the bottom edge, 1 once it is half-way up the screen
  const arrive = clamp01(((vh - top) / (vh * .5) - lag * .4) / .6);
  // leaving starts while the tile is still whole (its bottom just above mid-screen);
  // never further than its own height, so a short tile can't run into the headline
  const leave = clamp01(((vh * .46 - bottom) / (vh * .46) - lag * .35) / .65);
  return (1 - easeOut(arrive)) * far - easeIn(leave) * Math.min(far * .8, h * .9);
}
const farFor = vh => Math.min(vh * .42, 340);       // rows: how far below its place a tile starts
const standing = grid => [...grid.children].filter(t => !t.hidden && t.dataset.leaving === undefined);
const columns = tiles => [...new Set(tiles.map(t => t.offsetLeft))].sort((a, b) => a - b);
const lowest = tiles => tiles.reduce((a, t) => (!a || t.offsetTop > a.offsetTop ? t : a), null);

// Script path: set every tile's offset for the current scroll position.
function build() {
  if (threaded) return;
  const vh = innerHeight, far = farFor(vh);
  for (const [grid, fold] of grids) {
    const box = grid.getBoundingClientRect();
    const edges = fold?.getBoundingClientRect();
    if (fold ? edges.top > vh + 200 || edges.bottom < -vh * .35 : box.bottom < -far || box.top > vh + far) continue;
    const tiles = standing(grid), lefts = columns(tiles), last = lowest(tiles);
    const limits = fold && tiles.length ? headlineLimits(fold, grid, tiles, lefts, last) : [];
    for (const t of tiles) {
      const col = lefts.indexOf(t.offsetLeft);
      let y;
      if (fold) {
        const lastTop = box.top + last.offsetTop;             // where the last row rests now
        y = inOffset(clamp01(edges.top / vh), vh, box.top - edges.top, col)
          + outOffset(1 - edges.bottom / vh, vh, vh - (edges.bottom - lastTop), last.offsetHeight, col, limits[col]);
      } else y = rowOffset(box.top + t.offsetTop, t.offsetHeight, vh, far, col);
      t.style.translate = Math.abs(y) < .5 ? '' : `0 ${y.toFixed(1)}px`;
    }
  }
}

// Scroll-linked path: the same offsets, sampled along the scroll and given to the
// browser as keyframes on a view timeline. s counts pixels scrolled since the
// timeline's subject first touched the bottom of the screen; the timeline runs until
// the subject has left the top, `total` pixels later. Rebuilt whenever sizes change.
const steps = (from, to, n) => Array.from({ length: n + 1 }, (_, i) => from + (to - from) * i / n);
function frames(points, total, yAt) {
  return [...new Set(points.map(s => Math.max(0, Math.min(total, s))))].sort((a, b) => a - b)
    .map(s => ({ offset: s / total, translate: `0 ${yAt(s).toFixed(2)}px` }));
}
function compose() {
  for (const a of running.values()) a.cancel();
  running.clear();
  const vh = innerHeight, far = farFor(vh);
  for (const [grid, fold] of grids) {
    const tiles = standing(grid), lefts = columns(tiles);
    if (!tiles.length) continue;
    tiles.forEach(t => { t.style.translate = ''; });
    const link = (t, timeline, keys) => { const a = t.animate(keys, { timeline, fill: 'both' }); a.id = 'build'; running.set(t, a); };
    if (fold) {
      // one timeline for the section: its top crosses the screen during the first vh
      // pixels (in), its bottom during the last vh (out)
      const H = fold.offsetHeight, total = H + vh, last = lowest(tiles);
      const g = grid.getBoundingClientRect().top - fold.getBoundingClientRect().top;
      const start = vh - (H - g - last.offsetTop), h = last.offsetHeight;
      const timeline = new ViewTimeline({ subject: fold, axis: 'block' });
      const limits = headlineLimits(fold, grid, tiles, lefts, last);
      const points = [...steps(0, vh, 60), ...steps(H, total, 60)];
      const keys = lefts.map((_, col) => frames(points, total, s =>
        inOffset(clamp01(1 - s / vh), vh, g, col) + outOffset((s - H) / vh, vh, start, h, col, limits[col])));
      tiles.forEach(t => link(t, timeline, keys[lefts.indexOf(t.offsetLeft)]));
    } else {
      // one timeline per tile: it is its own subject (its layout box, not where it is drawn)
      for (const t of tiles) {
        const h = t.offsetHeight, total = h + vh, col = lefts.indexOf(t.offsetLeft);
        link(t, new ViewTimeline({ subject: t, axis: 'block' }),
          frames(steps(0, total, 48), total, s => rowOffset(vh - s, h, vh, far, col)));
      }
    }
  }
}

// ---- Pinned hero --------------------------------------------------------------------
const hero = document.querySelector('.hero');
let covered = false;
const cssScroll = CSS.supports('animation-timeline: scroll()');
const after = document.querySelector('.about');
function heroProgress() {
  if (!hero) return;
  // --p drives the hero's exit only where CSS can't follow the scroll itself (see style.css)
  if (!cssScroll) {
    const p = reduced.matches ? 0 : Math.max(0, Math.min(1, scrollY / hero.offsetHeight));
    hero.style.setProperty('--p', p.toFixed(3));
    if (after) {                                    // the shade that passes over the next section
      const t = reduced.matches ? 0 : 1 - after.getBoundingClientRect().top / innerHeight;
      after.style.setProperty('--veil', (.26 * Math.max(0, Math.min(1, t / .3, (1 - t) / .32))).toFixed(3));
    }
  }
  const now = scrollY >= hero.offsetHeight - 2;
  if (now !== covered) { covered = now; dispatchEvent(new CustomEvent('hero:covered', { detail: covered })); }
}

let ticking = false;
function schedule() { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; heroProgress(); build(); }); } }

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
  addEventListener('scroll', schedule, { passive: true });
  for (const e of ['resize', 'grid:changed', 'load']) addEventListener(e, () => { schedule(); if (threaded) recompose(); });
  heroProgress();
  initPointer();
}
