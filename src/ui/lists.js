// The two tables of contents.

import { h, icon } from './dom.js';
import { CHAPTERS, inChapter } from '../content/experiments.js';
import { INCIDENTS } from '../content/incidents.js';
import * as store from './store.js';

const KIND = { draw: 'Draw a curve', choice: 'Pick an answer', number: 'Estimate a number' };
const mark = (id) => {
  const f = store.first(id);
  return f
    ? h(
        'span.mk',
        { 'data-r': f.right ? '1' : '0' },
        icon(f.right ? 'tick' : 'redo', 16),
        f.right ? 'you called it' : 'it surprised you',
      )
    : null;
};

export const chapters = () =>
  h(
    'div.chapters',
    CHAPTERS.map((c) =>
      h(
        'section',
        { id: `ch-${c.id}` },
        h(
          'div.chh',
          h('h3', c.title),
          h('p', c.line),
          h('p.small.soft', c.tools),
          c.page ? h('p', h('a', { href: `#${c.page[0]}` }, c.page[1])) : null,
        ),
        h(
          'ul',
          inChapter(c.n).map((e) =>
            h(
              'li',
              h(
                'a',
                { href: `#${e.id}` },
                icon(e.predict.type),
                h('span', h('b', e.title), h('small', KIND[e.predict.type])),
                mark(e.id),
              ),
            ),
          ),
        ),
      ),
    ),
  );

export const pagers = (list = INCIDENTS) =>
  h(
    'div.pagers',
    list.map((i) => {
      const won = store.beaten(i.id);
      return h(
        'a.pg',
        { href: `#incident-${i.id}` },
        h(
          'span.lv',
          { 'aria-label': `Level ${i.level} of 3` },
          [1, 2, 3].map((n) => h('i', { 'data-on': n <= i.level ? '1' : null })),
        ),
        h('b', i.title),
        h('p', i.brief),
        h(
          'span.pgf',
          `about ${i.minutes} min`,
          won
            ? h(
                'em',
                icon('tick', 16),
                `over in ${Math.floor(won.secs / 60)}:${String(won.secs % 60).padStart(2, '0')}`,
              )
            : null,
        ),
      );
    }),
  );

export const experimentsPage = () => ({
  title: 'Experiments',
  el: h(
    'article',
    h(
      'section.wall.wrap.intro',
      h('h1', 'Experiments'),
      h(
        'p.ask',
        'Each one asks what you think will happen, then runs it. Commit first, even when you are guessing. Being wrong here is cheap, and it is the part you will remember.',
      ),
      h('p', 'Never used Docker, Kubernetes or AWS? ', h('a', { href: '#start' }, 'Start here'), ' first.'),
    ),
    h('section.wrap.band', chapters()),
  ),
});
export const incidentsPage = () => ({
  title: 'Incidents',
  el: h(
    'article',
    h(
      'section.desk.wrap.band',
      h('h1', 'Incidents'),
      h(
        'p.ask',
        'You are on call for Nightjar. Your phone buzzes. Nothing is scripted: each one is a system with one thing wrong, and it reacts to whatever you do.',
      ),
      pagers(),
    ),
  ),
});
