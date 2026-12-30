// One page, several views. The part after # names the view.

import { h, fill, attr } from './dom.js';
import { potoo } from './potoo.js';
import { homePage } from './home.js';
import { startPage } from './start.js';
import { experimentPage } from './experiment.js';
import { incidentPage } from './incident.js';
import { requestPage } from './request.js';
import { doorPage } from './door.js';
import { sandboxPage } from './sandbox.js';
import { logbookPage } from './logbook.js';
import { experimentsPage, incidentsPage } from './lists.js';
import { byId } from '../content/experiments.js';
import { incident } from '../content/incidents.js';

const NAV = [
  ['start', 'Start here'],
  ['experiments', 'Experiments'],
  ['incidents', 'Incidents'],
  ['request', 'Follow a request'],
  ['front-door', 'The front door'],
  ['sandbox', 'Sandbox'],
  ['logbook', 'Logbook'],
];
const main = document.querySelector('main');
const nav = document.querySelector('.top nav');
document.querySelector('.brand').prepend(potoo(44, 'calm'));
const go = (hash) => {
  location.hash = hash;
};
let page = null;

function show(first) {
  const id = decodeURIComponent(location.hash.slice(1)) || 'home';
  page?.destroy?.();
  const inc = id.startsWith('incident-') && incident(id.slice(9));
  const exp = byId(id);
  const step = id === 'start' || id.startsWith('start-');
  page = step
    ? startPage(id.slice(6))
    : inc
      ? incidentPage(inc.id)
      : exp
        ? experimentPage(id, go)
        : (
            {
              experiments: experimentsPage,
              incidents: incidentsPage,
              request: requestPage,
              'front-door': doorPage,
              sandbox: sandboxPage,
              logbook: logbookPage,
            }[id] || homePage
          )(go);
  fill(main, page.el);
  document.title = page.title ? `${page.title} · Potoo` : 'Potoo';
  const on = step ? 'start' : inc ? 'incidents' : exp ? 'experiments' : id;
  for (const a of nav.children) attr(a, 'aria-current', a.dataset.p === on ? 'page' : null);
  const here = nav.querySelector('[aria-current]');
  nav.scrollLeft = here ? here.offsetLeft - nav.offsetLeft - 40 : 0; // on a phone the row is wider than the screen
  if (!first) {
    scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
}
fill(
  nav,
  NAV.map(([p, t]) => h('a', { href: `#${p}`, 'data-p': p }, t)),
);
addEventListener('hashchange', () => show(false));
show(true);
