// Portfolio page: every listed project, in the client's order.
import { loadProjects } from './projects.js?v=347cdf8115';
import { projectCard, bindFilters } from './grid.js?v=ecbe081f9b';
import { initProjectView } from './project-view.js?v=c76058b307';
import { initNav } from './nav.js?v=b1556581c0';
import { initMotion, observeBuild } from './motion.js?v=89b5f7909e';

const grid = document.querySelector('#portfolio-grid');
const count = document.querySelector('#count');
const say = (n, f) => { count.textContent = `${n} ${f === 'all' ? '' : f + ' '}project${n === 1 ? '' : 's'}`; };

initMotion();
loadProjects().then(({ projects: all }) => {
  const projects = all.filter(p => p.listed);       // unlisted ones open only from their links
  // Tiles take a repeating rhythm of sizes (large, tall, wide); placeholders
  // (no photos yet) always take a regular tile.
  const RHYTHM = ['big', '', '', 'tall', '', 'wide', '', '', '', 'tall', 'wide', ''];
  projects.forEach((p, i) => {
    const card = projectCard(p, { showSize: true });
    const size = RHYTHM[i % RHYTHM.length];
    if (size && p.cover) card.classList.add(size);
    grid.append(card);
  });
  say(projects.length, 'all');
  bindFilters([...document.querySelectorAll('[data-filter]')], grid, f =>
    say(f === 'all' ? projects.length : projects.filter(p => p.category === f).length, f));
  observeBuild(grid);
}).catch(e => console.error('Project content unavailable', e));

initProjectView();
initNav();
