// Home page.
import { loadProjects } from './projects.js?v=e00c4cf049';
import { projectCard, bindFilters } from './grid.js?v=ee4b432c59';
import { initProjectView } from './project-view.js?v=fba0923f9f';
import { initNav } from './nav.js?v=b1556581c0';
import { initSketches } from './sketches.js?v=eaee220d31';
import { initMotion, observeReveals, observeParallax } from './motion.js?v=bee42f81cc';

const grid = document.querySelector('#project-grid');

async function projects() {
  try {
    const data = await loadProjects();
    const listed = data.projects.filter(p => p.listed);
    listed.filter(p => p.featured).forEach(p => grid.append(projectCard(p)));
    document.querySelector('#all-count').textContent = `All ${listed.length} projects`;
    bindFilters([...document.querySelectorAll('#work [data-filter]')], grid);
    observeReveals(grid); observeParallax(grid);
  } catch (e) { console.error('Project content unavailable', e); }
}

initMotion();
projects();
initProjectView();
initNav();
initSketches(document.querySelector('.about-spread'));
