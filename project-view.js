// Full-screen project view. Not a separate page: it opens over whichever page
// you are on, driven by the URL hash (#project/<slug>), so every project has a
// shareable link, the back button closes it, and links between projects work.
import { loadProjects, projectHash, slugFromHash, label, facts } from './projects.js?v=d5322d3f13';
import { openLightbox } from './lightbox.js?v=8e783f8351';
import { observeReveals } from './motion.js?v=af1c740e84';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const phone = matchMedia('(max-width: 700px) and (orientation: portrait)');
let view, scroller, lastFocus = null, current = null;

function el(tag, attrs = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), attrs);
  n.append(...kids.filter(k => k != null));
  return n;
}

function build() {
  view = el('div', { className: 'project-view', id: 'project-view', hidden: true });
  view.setAttribute('role', 'dialog'); view.setAttribute('aria-modal', 'true');
  view.setAttribute('aria-labelledby', 'pv-title');
  const close = el('button', { className: 'pv-close', type: 'button', textContent: 'Close' });
  close.setAttribute('aria-label', 'Close project');
  close.addEventListener('click', closeProject);
  scroller = el('div', { className: 'pv-scroll' });
  view.append(scroller, close);
  view.addEventListener('keydown', e => { if (e.key === 'Escape') closeProject(); });
  document.body.append(view);
}

// `listed` is the public sequence. An unlisted project still opens from its
// link; it just has no number, and Next leads back into the listed sequence.
function render(p, listed) {
  const i = listed.findIndex(x => x.slug === p.slug);
  const next = listed[(i + 1) % listed.length];
  // A landscape cover is cut to a sliver on an upright phone, so a project can
  // name a portrait photo (`heroTall`) to lead there instead.
  const heroAt = p.heroTall && phone.matches ? p.heroTall : 0;
  const hero = p.images[heroAt];
  const rest = p.images.map((src, k) => ({ src, k })).filter(x => x.k !== heroAt);

  // Every photo opens the full-screen viewer at that photo.
  const openAt = (k, from) => openLightbox(p.images, k, { title: p.title, notes: p.frames?.map(f => f.note), returnFocus: from });
  const isVideo = src => /\.(mp4|webm|mov)(\?|$)/i.test(src);
  const media = (src, alt, lazy) => isVideo(src)
    ? el('video', { src, muted: true, loop: true, autoplay: true, playsInline: true, preload: 'metadata' })
    : el('img', { src, alt, decoding: 'async', ...(lazy ? { loading: 'lazy' } : {}) });

  const head = el('header', { className: 'pv-hero' + (hero ? '' : ' is-placeholder') },
    hero ? media(hero, `${p.title} — main view`, false) : null,
    hero ? el('button', { className: 'pv-hero-open', type: 'button', textContent: `View all ${p.images.length} photos`, onclick: e => openAt(heroAt, e.currentTarget) }) : null,
    el('div', { className: 'pv-hero-copy' },
      el('p', { className: 'pv-kind', textContent: label(p) }),
      el('h1', { id: 'pv-title', textContent: p.title }),
      p.tagline ? el('p', { className: 'pv-tagline', textContent: p.tagline }) : null));

  const meta = el('dl', { className: 'pv-meta' },
    ...facts(p).flatMap((f, k) => [el('dt', { textContent: k ? 'Size' : 'Type' }), el('dd', { textContent: f })]),
    ...(p.press.length ? [el('dt', { textContent: 'Featured' }), ...p.press.map(x => el('dd', { textContent: x }))] : []));
  // Nothing to add beyond the cover (no write-up, size or press): go straight to the photos.
  const hasStory = p.body.length || p.press.length || p.size;
  const story = !hasStory ? null : el('section', { className: 'pv-story' + (p.placeholder ? ' is-placeholder' : '') }, meta,
    el('div', { className: 'pv-body' }, ...p.body.map(t => el('p', { textContent: t }))));

  // Gallery rhythm: one wide image, then a pair, repeating. Projects with
  // `frames` say how each photo sits instead (see prepare_project_media.py).
  const frame = k => p.frames?.[k] ?? {};
  const aim = (node, k) => { if (frame(k).focus) node.style.objectPosition = `50% ${frame(k).focus}%`; return node; };
  if (hero) aim(head.firstChild, heroAt);
  const gallery = el('section', { className: 'pv-gallery' + (p.frames ? ' is-framed' : '') },
    ...rest.map(({ src, k }, n) => el('figure', { className: p.frames ? frame(k).shape : n % 3 === 0 ? 'wide' : '' },
      el('button', { className: 'pv-media', type: 'button', ariaLabel: `Open photo ${k + 1} of ${p.images.length}${frame(k).note ? `, ${frame(k).note.toLowerCase()}` : ''}`, onclick: e => openAt(k, e.currentTarget) },
        aim(media(src, `${p.title} — view ${k + 1}`, true), k),
        frame(k).note ? el('span', { className: 'pv-note', textContent: frame(k).note }) : null))));
  gallery.querySelectorAll('.pv-media').forEach(b => { b.dataset.reveal = 'media'; b.dataset.stagger = ''; b.dataset.cursor = 'Open'; });
  head.querySelector('h1').dataset.reveal = 'lines';
  head.querySelectorAll('.pv-kind, .pv-tagline, .pv-hero-open').forEach((n, i) => { n.dataset.reveal = ''; n.style.setProperty('--d', `${.15 + i * .12}s`); });
  if (story) [meta, story.querySelector('.pv-body')].forEach((n, i) => { n.dataset.reveal = ''; n.style.setProperty('--d', `${i * .12}s`); });

  const foot = el('footer', { className: 'pv-next' },
    el('a', { className: 'pv-all text-link', href: './work.html', textContent: 'All projects' }),
    el('a', { className: 'pv-next-link', href: projectHash(next.slug) },
      el('small', { textContent: 'Next' }),
      el('strong', { textContent: next.title })));

  foot.dataset.reveal = '';
  // The cover photo itself opens the viewer too (anywhere but its button).
  if (hero) head.addEventListener('click', e => { if (!e.target.closest('button, a')) openAt(heroAt, head.querySelector('.pv-hero-open')); });
  scroller.replaceChildren(...[head, story, gallery, foot].filter(Boolean));
  document.fonts.ready.then(() => observeReveals(scroller, scroller));
}

// The card for a project, if it is on screen: its photo grows into the cover on
// open and the cover shrinks back into it on close (View Transitions, where supported).
function cardMedia(slug) {
  const m = document.querySelector(`.project-card[href$="#project/${slug}"]`);
  if (!m) return null;
  const r = m.getBoundingClientRect();
  return r.bottom > 0 && r.top < innerHeight && r.width > 0 ? m : null;
}
const canMorph = () => !!document.startViewTransition && !reduced.matches;

async function show(slug) {
  if (view && !view.hidden && slug === current) return;   // e.g. Back just closed the photo viewer
  const { projects } = await loadProjects();
  const p = projects.find(x => x.slug === slug);
  if (!p) return closeProject();
  if (!view) build();
  const wasOpen = !view.hidden;
  if (!wasOpen) lastFocus = document.activeElement;
  const apply = () => {
    render(p, projects.filter(x => x.listed));
    current = slug;
    document.title = `${p.title} — Kenj So`;
    view.classList.remove('no-shared');
    view.hidden = false;
    document.documentElement.classList.add('pv-open');
    // Reset only once the view is displayed: while it is hidden (display: none)
    // browsers ignore scroll changes and restore the previous project's offset.
    scroller.scrollTop = 0;
    view.querySelector('.pv-close').focus({ preventScroll: true });
  };
  view.getAnimations().forEach(a => a.cancel());   // a closing fade must not finish over us
  if (!wasOpen && canMorph()) {
    const from = cardMedia(slug);
    if (from) from.style.viewTransitionName = 'project-cover';
    const t = document.startViewTransition(() => { if (from) from.style.viewTransitionName = ''; apply(); });
    t.finished.catch(() => {}); t.ready.catch(() => {});      // an interrupted transition is fine
    return;
  }
  apply();
  if (reduced.matches) return;
  if (!wasOpen) view.animate([{ opacity: 0, clipPath: 'inset(8% 0 0 0)' }, { opacity: 1, clipPath: 'inset(0 0 0 0)' }], { duration: 650, easing: 'cubic-bezier(.2,.7,.2,1)' });
  else scroller.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: 'ease-out' });
}

function hide() {
  if (!view || view.hidden || !current) return;
  const slug = current;
  current = null;
  document.title = document.querySelector('meta[name=page-title]')?.content || 'Kenj So — Interior Design';
  const done = () => {
    if (current) return;                       // another project opened meanwhile
    view.hidden = true; document.documentElement.classList.remove('pv-open'); lastFocus?.focus?.({ preventScroll: true });
  };
  if (reduced.matches) return done();
  view.getAnimations().forEach(a => a.cancel());
  if (canMorph()) {
    // Shrink the cover back into its card, unless either is out of sight.
    const to = scroller.scrollTop < innerHeight * .5 ? cardMedia(slug) : null;
    view.classList.toggle('no-shared', !to);
    const t = document.startViewTransition(() => { done(); if (to) to.style.viewTransitionName = 'project-cover'; });
    t.finished.catch(() => {}).finally(() => { if (to) to.style.viewTransitionName = ''; });
    t.ready.catch(() => {});
    return;
  }
  view.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, easing: 'ease-in' }).finished.then(done, () => {});
}

export function closeProject() {
  // Opened from this page: step back to the entry we pushed, so Close and the
  // browser's Back button do the same thing. Arrived by deep link: clear the hash.
  if (history.state?.pv && slugFromHash()) { history.back(); return; }
  history.replaceState(null, '', location.pathname + location.search);
  hide();
}

function route() {
  const slug = slugFromHash();
  if (slug) show(slug); else hide();
}

export function initProjectView() {
  // Project links are ordinary anchors (shareable, work without JS). On this
  // page we take over: opening pushes ONE history entry; moving to another
  // project while the view is open replaces it, so Back always returns to the page.
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href*="#project/"]');
    if (!a || a.pathname !== location.pathname || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const url = location.pathname + location.search + a.hash;
    if (current) history.replaceState(history.state, '', url);
    else history.pushState({ pv: 1 }, '', url);
    route();
  });
  addEventListener('popstate', route);
  addEventListener('hashchange', route);
  route();
}
