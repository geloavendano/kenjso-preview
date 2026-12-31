// Portfolio page: every listed project, in the client's order.
import { loadProjects } from './projects.js?v=e00c4cf049';
import { projectCard, bindFilters } from './grid.js?v=ee4b432c59';
import { initProjectView } from './project-view.js?v=fba0923f9f';
import { initNav } from './nav.js?v=b1556581c0';
import { initMotion, observeReveals, observeParallax } from './motion.js?v=bee42f81cc';

const grid = document.querySelector('#portfolio-grid');
const count = document.querySelector('#count');
const say = (n, f) => { count.textContent = `${n} ${f === 'all' ? '' : f + ' '}project${n === 1 ? '' : 's'}`; };

initMotion();
loadProjects().then(({ projects: all }) => {
  const projects = all.filter(p => p.listed);       // unlisted ones open only from their links
  projects.forEach(p => grid.append(projectCard(p, { showSize: true })));
  say(projects.length, 'all');
  bindFilters([...document.querySelectorAll('[data-filter]')], grid, f =>
    say(f === 'all' ? projects.length : projects.filter(p => p.category === f).length, f));
  observeReveals(grid); observeParallax(grid);
}).catch(e => console.error('Project content unavailable', e));

initProjectView();
initNav();
