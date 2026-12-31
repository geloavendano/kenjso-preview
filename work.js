// Portfolio page: every project, tiled.
import { loadProjects } from './projects.js?v=9c7a8cf86f';
import { projectCard, bindFilters } from './grid.js?v=dad8cb7ca8';
import { initProjectView } from './project-view.js?v=16624836ae';
import { initNav } from './nav.js?v=b1556581c0';

const grid = document.querySelector('#portfolio-grid');
const count = document.querySelector('#count');
const say = (n, f) => { count.textContent = `${n} ${f === 'all' ? '' : f + ' '}project${n === 1 ? '' : 's'}`; };

loadProjects().then(({ projects: all }) => {
  const projects = all.filter(p => p.listed);       // unlisted ones open only from their links
  // Featured work leads, in the home page's order. Tiles take a repeating
  // rhythm of sizes (large, tall, wide) so the wall reads like a contact sheet.
  // Placeholders (no photos yet) always take a regular tile.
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
}).catch(e => console.error('Project content unavailable', e));

initProjectView();
initNav();
