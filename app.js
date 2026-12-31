// Home page.
import { loadProjects } from './projects.js?v=6177aabf41';
import { projectCard, bindFilters } from './grid.js?v=714c1d8381';
import { initProjectView } from './project-view.js?v=36de6c18db';
import { initNav } from './nav.js?v=b1556581c0';
import { initSketches } from './sketches.js?v=efa8682b7b';

const grid = document.querySelector('#project-grid');

async function projects() {
  try {
    const data = await loadProjects();
    data.projects.filter(p => p.featured && p.listed).forEach(p => grid.append(projectCard(p)));
    const more = Object.assign(document.createElement('a'), { className: 'more-projects travertine', href: './work.html' });
    more.append(Object.assign(document.createElement('span'), { textContent: `All ${data.projects.filter(p => p.listed).length} projects` }));
    grid.append(more);
    bindFilters([...document.querySelectorAll('#work [data-filter]')], grid);
  } catch (e) { console.error('Project content unavailable', e); }
}

projects();
initProjectView();
initNav();
initSketches(document.querySelector('#about'));

// The brass trim catches the light once, as it scrolls into view.
const trim = document.querySelector('.brass-trim');
if (trim) new IntersectionObserver(([e], io) => {
  if (e.isIntersecting) { trim.classList.add('is-lit'); io.disconnect(); }
}, { threshold: 1 }).observe(trim);
