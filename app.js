// Home page.
import { loadProjects } from './projects.js?v=347cdf8115';
import { projectCard, bindFilters } from './grid.js?v=ecbe081f9b';
import { initProjectView } from './project-view.js?v=84e77c7b5b';
import { initNav } from './nav.js?v=b1556581c0';
import { initSketches } from './sketches.js?v=eaee220d31';
import { initMotion, observeBuild } from './motion.js?v=be4e5f4a38';

const grid = document.querySelector('#project-grid');

async function projects() {
  try {
    const data = await loadProjects();
    const listed = data.projects.filter(p => p.listed);
    listed.filter(p => p.featured).forEach(p => grid.append(projectCard(p)));
    const more = Object.assign(document.createElement('a'), { className: 'more-projects', href: './work.html' });
    more.append(Object.assign(document.createElement('span'), { textContent: `All ${listed.length} projects` }));
    grid.append(more);
    bindFilters([...document.querySelectorAll('#work [data-filter]')], grid);
    observeBuild(grid, { ahead: true });
  } catch (e) { console.error('Project content unavailable', e); }
}

initMotion();
projects();
initProjectView();
initNav();
initSketches(document.querySelector('.about-spread'));
