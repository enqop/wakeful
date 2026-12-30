// The path: eleven stages, and how far you are.

import { h, fill, md, icon } from './dom.js';
import { STAGES, ROUTE, LESSONS, stage } from '../content/path.js';
import { PARTS, LINKS, wire } from '../content/map.js';
import { byId } from '../content/experiments.js';
import { incident } from '../content/incidents.js';
import { questions, place, onward } from './lesson.js';
import * as store from './store.js';

const did = (x) =>
  ({
    lesson: () => !!store.get().quiz[x.hash],
    check: () => !!store.get().quiz[x.hash],
    try: () => !!store.first(x.id),
    call: () => !!store.beaten(x.id),
  })[x.kind]();
/** A stage whose check went well counts as known, even if its lessons were skipped. */
export const known = (s) => store.get().quiz[`check-${s.id}`]?.right === true;
const settled = (x) => did(x) || (known(x.stage) && (x.kind === 'lesson' || x.kind === 'check'));

/** Where to go on: the place you were at last, or the first open one. */
export function here() {
  const last = store.get().here?.hash;
  const at = ROUTE.find((x) => x.hash === last);
  if (at && !settled(at)) return at;
  const i = at ? ROUTE.indexOf(at) : -1;
  return ROUTE.slice(i + 1).find((x) => !settled(x)) || ROUTE.find((x) => !settled(x)) || ROUTE[0];
}
export const begun = () => !!store.get().here || store.get().preds.length > 0;

/** The part of the system a stage is about, as a very small map. */
function mini(s) {
  const seen = new Set(STAGES.slice(0, s.n).flatMap((x) => x.parts));
  const X = (c) => 4 + c * 26;
  const Y = (r) => 4 + r * 17;
  return h(
    'svg',
    { viewBox: '0 0 156 86', class: 'mini', 'aria-hidden': 'true' },
    LINKS.map((l) => {
      const [a, b] = [PARTS[l[0]].at, PARTS[l[1]].at];
      return h('path', {
        d: `M${X(a[0]) + 10} ${Y(a[1]) + 5}L${X(b[0]) + 10} ${Y(b[1]) + 5}`,
        'data-s':
          seen.has(l[0]) && seen.has(l[1]) ? (s.parts.includes(l[0]) && s.parts.includes(l[1]) ? 'now' : 'old') : null,
        'data-w': wire(l),
      });
    }),
    Object.entries(PARTS).map(([id, p]) =>
      h('rect', {
        x: X(p.at[0]),
        y: Y(p.at[1]),
        width: 20,
        height: 10,
        rx: 2,
        'data-s': s.parts.includes(id) ? 'now' : seen.has(id) ? 'old' : null,
      }),
    ),
  );
}

const KIND = { try: 'Experiment', call: 'Incident' };
const row = (x, name, sub) =>
  h(
    'li',
    { 'data-done': did(x) ? '1' : null },
    h(
      'a',
      { href: `#${x.hash}` },
      h('i', did(x) ? icon('tick', 16) : null),
      h('span', h('b', name), sub ? h('small', sub) : null),
    ),
  );

export function pathList() {
  const cur = here();
  return h(
    'ol.path',
    STAGES.map((s) => {
      const mine = ROUTE.filter((x) => x.stage === s);
      const less = mine.filter((x) => x.kind === 'lesson');
      const more = mine.filter((x) => x.kind === 'try' || x.kind === 'call');
      const check = mine.find((x) => x.kind === 'check');
      const n = less.filter(did).length;
      const many = (k, one) => {
        const c = mine.filter((x) => x.kind === k).length;
        return c ? `${c} ${one}${c > 1 ? 's' : ''}` : null;
      };
      const all = mine.filter(did).length;
      return h(
        'li',
        { 'data-now': cur.stage === s ? '1' : null },
        h(
          'details',
          { open: cur.stage === s },
          h(
            'summary',
            h('span.stn', String(s.n)),
            h(
              'span',
              h('h2', s.name),
              h('span.ask', s.line),
              h(
                'span.small.soft',
                [many('lesson', 'lesson'), many('try', 'experiment'), many('call', 'incident')]
                  .filter(Boolean)
                  .join(', '),
                all ? `. ${all} of ${mine.length} done` : '',
              ),
            ),
            s.parts.length ? mini(s) : h('span.mini'),
            h('i.fold'),
          ),
          h(
            'div.stbody',
            less.length
              ? h(
                  'div',
                  h('h3', 'Lessons'),
                  h(
                    'ul.rows',
                    less.map((x, i) => row(x, s.lessons[i].title)),
                  ),
                  check
                    ? h(
                        'p.small',
                        known(s)
                          ? 'You have passed the check for this stage.'
                          : n === less.length
                            ? h('a', { href: `#${check.hash}` }, 'Take the check for this stage')
                            : [
                                'Already know this? ',
                                h('a', { href: `#${check.hash}` }, 'Take the check'),
                                ' and skip the lessons.',
                              ],
                      )
                    : null,
                )
              : null,
            more.length
              ? h(
                  'div',
                  h('h3', less.length ? 'Then try it' : 'What is left'),
                  h(
                    'ul.rows',
                    more.map((x) => row(x, x.kind === 'try' ? byId(x.id).title : incident(x.id).title, KIND[x.kind])),
                  ),
                  s.page ? h('p', h('a', { href: `#${s.page[0]}` }, s.page[1])) : null,
                )
              : null,
            s.real
              ? h(
                  'dl.mix',
                  s.real.map(([a, b]) => h('div', h('dt', a), h('dd', md(b)))),
                )
              : null,
          ),
          h('p.can', h('strong', 'Afterwards: '), s.can),
        ),
      );
    }),
  );
}

export function learnPage() {
  const cur = here();
  const some = begun();
  const n = ROUTE.filter((x) => x.kind === 'lesson' && did(x)).length;
  return {
    title: 'Learn',
    el: h(
      'article',
      h(
        'section.wall.wrap.intro',
        h('h1', some ? 'Your path' : 'From “what is a server?” to being on call'),
        h(
          'p.ask',
          some
            ? `${n} of ${LESSONS.length} lessons done. The next one: ${place(cur).name}`
            : `${LESSONS.length} lessons in ${STAGES.length} stages. Each begins with a problem, shows you the idea in a picture you can touch, and then the real file or the real command. You need no experience.`,
        ),
        h(
          'div.row',
          h('a.btn', { href: place(cur).href }, some ? 'Carry on' : 'Start with the first lesson', icon('next')),
          h('a.btn.line', { href: '#map' }, 'See how it all connects'),
          h('a.btn.line', { href: '#words' }, 'Look up a word'),
        ),
      ),
      h('section.wrap.band', pathList()),
    ),
    destroy() {},
  };
}

export function checkPage(id) {
  const s = stage(id);
  const out = h('div', { role: 'status' });
  const nextStage = STAGES[s.n];
  const list = questions(`check-${id}`, s.check, (right, of) => {
    const pass = right === of || (of > 3 && right === of - 1);
    store.answered(`check-${id}`, pass);
    fill(
      out,
      h('h2', pass ? `${right} of ${of}. You know this.` : `${right} of ${of}. Not yet.`),
      h(
        'p',
        pass
          ? right === of
            ? 'You can skip the lessons of this stage. The experiments are worth your time all the same.'
            : 'Read once more why the other one was wrong. Then go on.'
          : 'That is what the check is for. These lessons will help most:',
      ),
      pass
        ? null
        : h(
            'ul.rows',
            s.lessons.map((l) => h('li', h('a', { href: `#learn-${l.id}` }, h('i'), h('span', h('b', l.title))))),
          ),
      h('div.row', onward(`check-${id}`), pass && nextStage ? h('a.btn.line', { href: '#learn' }, 'The path') : null),
    );
    out.scrollIntoView({ block: 'nearest' });
  });
  store.visit(`check-${id}`);
  return {
    title: `Check: ${s.name}`,
    el: h(
      'article',
      h(
        'section.wall.wrap.intro',
        h('p.crumb', h('a', { href: '#learn' }, `Stage ${s.n}: ${s.name}`)),
        h('h1', 'Do you know this?'),
        h(
          'p.ask',
          `${s.check.length} new situations. Nothing here is a trick. If you know it, you can go on without the lessons.`,
        ),
      ),
      h('section.wrap.band.stick', h('div', list, out)),
    ),
    destroy() {},
  };
}
