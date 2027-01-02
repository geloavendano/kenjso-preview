// Home page.
import { loadProjects } from './projects.js?v=cb73ec66dd';
import { projectCard, bindFilters } from './grid.js?v=9bc124a1e5';
import { initProjectView } from './project-view.js?v=a98253febf';
import { initNav } from './nav.js?v=b1556581c0';
import { initSketches } from './sketches.js?v=eaee220d31';
import { initMotion, observeBuild } from './motion.js?v=af1c740e84';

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
