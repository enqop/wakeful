// One page, several views. The part after # names the view.

import { h, fill, attr } from './dom.js';
import { potoo } from './potoo.js';
import { homePage } from './home.js';
import { learnPage, checkPage } from './learn.js';
import { lessonPage } from './lesson.js';
import { mapPage } from './map.js';
import { wordsPage } from './words.js';
import { experimentPage } from './experiment.js';
import { incidentPage } from './incident.js';
import { requestPage } from './request.js';
import { doorPage } from './door.js';
import { sandboxPage } from './sandbox.js';
import { logbookPage } from './logbook.js';
import { experimentsPage, incidentsPage } from './lists.js';
import { byId } from '../content/experiments.js';
import { incident } from '../content/incidents.js';
import { lesson, stage, OLD } from '../content/path.js';

const NAV = [
  ['learn', 'Learn'],
  ['map', 'The map'],
  ['experiments', 'Experiments'],
  ['incidents', 'Incidents'],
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
  const [, kind, name] = id.match(/^(learn|start|check)-(.+)$/) || [];
  const less = kind && kind !== 'check' && lesson(OLD[name] || name);
  const check = kind === 'check' && stage(name)?.check.length;
  page = less
    ? lessonPage(less.id)
    : check
      ? checkPage(name)
      : inc
        ? incidentPage(inc.id)
        : exp
          ? experimentPage(id, go)
          : (
              {
                learn: learnPage,
                start: learnPage,
                map: mapPage,
                words: wordsPage,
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
  const on =
    kind || ['start', 'words'].includes(id)
      ? 'learn'
      : inc
        ? 'incidents'
        : exp || id === 'front-door'
          ? 'experiments'
          : id === 'request'
            ? 'map'
            : id;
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
