// One lesson: the problem, the idea, a picture to play with, the real file, the
// terminal, and at the end whether it stuck.

import { h, fill, md, icon, copy, attr, calm } from './dom.js';
import { answers } from './widgets.js';
import { figure } from './figure.js';
import { bench, spot } from './bench.js';
import { hands } from './hands.js';
import { corner } from './map.js';
import { explain, wordlist } from './words.js';
import { byId } from '../content/experiments.js';
import { incident } from '../content/incidents.js';
import { lesson, stageOf, LESSONS, after } from '../content/path.js';
import { partsOf } from '../content/map.js';
import { WORDS } from '../content/words.js';
import * as store from './store.js';

/** What a place on the path is called, and where it leads. */
export function place(x) {
  if (!x) return null;
  const name = {
    lesson: () => lesson(x.id).title,
    check: () => `The check for “${x.stage.name}”`,
    try: () => byId(x.id).title,
    call: () => `Incident: ${incident(x.id).title}`,
  }[x.kind]();
  return { name, href: `#${x.hash}` };
}
export const onward = (hash) => {
  const n = place(after(hash));
  return n
    ? h('a.btn', { href: n.href }, `Next: ${n.name}`, icon('next'))
    : h('a.btn', { href: '#learn' }, 'Back to the path', icon('next'));
};

/** Questions one below the other. `done(right)` is called when all are answered. */
export function questions(name, list, done) {
  let open = list.length;
  let right = 0;
  return h(
    'ol.asks',
    list.map((c, i) => {
      const why = h('p.why1', { role: 'status' });
      const a = answers(
        `${name}-${i}`,
        c.of.map((x) => md(x[0])),
        (k) => {
          a.reveal(c.a, 'The better answer');
          right += k === c.a ? 1 : 0;
          fill(why, k === c.a ? md(c.of[k][1]) : [md(c.of[k][1]), h('br'), md(c.of[c.a][1].replace(/^Yes[.:,] /, ''))]);
          if (!--open) done(right, list.length);
        },
      );
      return h('li', h('p.ask', md(c.q)), a, why);
    }),
  );
}

function words(L) {
  const E = L.explain;
  const text = h('textarea', {
    id: 'mine',
    rows: 5,
    placeholder: 'Write as if you were talking to a friend.',
    oninput: () => {
      show.disabled = text.value.trim().length < 20;
    },
  });
  text.value = store.said(L.id)?.text || '';
  const out = h('div', { role: 'status' });
  const show = h(
    'button.btn',
    {
      type: 'button',
      disabled: text.value.trim().length < 20,
      onclick: () => {
        store.tell(L.id, text.value.trim());
        fill(
          out,
          h('p', h('strong', 'Did you mention these?')),
          h(
            'ul.points',
            E.points.map((p, i) =>
              h('li', h('label', h('input', { type: 'checkbox', id: `pt-${i}` }), h('span', md(p)))),
            ),
          ),
          h('details.model', h('summary', 'How it could be said'), h('p', md(E.model))),
        );
      },
    },
    'Compare',
  );
  return h(
    'div.mine',
    h('h2', 'In your own words'),
    h('p.ask', md(E.q)),
    h('label.sr', { for: 'mine' }, 'Your explanation'),
    text,
    h('div.row', show, h('span.small.soft', 'It is kept in your logbook, only in this browser.')),
    out,
  );
}

export function lessonPage(id) {
  const L = lesson(id);
  const S = stageOf(id);
  const n = S.lessons.indexOf(L);
  const kill = [];
  const keep = (x) => {
    kill.push(x.destroy);
    return x.el;
  };
  const parts = [];
  const section = (label, cls, ...k) => {
    const s = h(`section.wrap.band${cls}`, { tabindex: '-1' }, k);
    parts.push([label, s]);
    return s;
  };
  const top = L.fig || L.inside;
  const rest = [];
  if (L.fig && L.inside) rest.push(section('How it works', '.inside', h('h2', L.inside.title), keep(figure(L.inside))));
  for (const B of [].concat(L.bench || []))
    rest.push(
      section(
        rest.some((x) => x.classList.contains('benchband')) ? null : 'Change the file',
        '.benchband',
        h('h2', B.title),
        h('p.ask', md(B.lead)),
        keep(bench(B)),
      ),
    );
  if (L.spot) rest.push(section(null, '.spotband', h('h2', 'Find the mistake'), keep(spot(L.spot))));
  if (L.hands)
    rest.push(
      section(
        L.hands.together ? 'Do it' : 'Use the terminal',
        '.desk.handsband',
        h('h2', L.hands.title),
        h('p.ask', md(L.hands.intro)),
        keep(hands(L.hands)),
      ),
    );
  const mine = partsOf(id);
  if (mine.length) {
    const c = corner(mine);
    kill.push(c.destroy);
    rest.push(section('How it connects', '.connects', h('h2', 'How it connects'), c.el));
  }
  if (L.mix)
    rest.push(
      section(
        null,
        '.mixband',
        h('h2', 'Easily mixed up'),
        h(
          'dl.mix',
          L.mix.map(([q, a]) => h('div', h('dt', md(q)), h('dd', md(a)))),
        ),
      ),
    );
  const result = h('p', { role: 'status' });
  const next = onward(`learn-${id}`);
  const check = section(
    'Check yourself',
    '.stick',
    h(
      'div',
      h('h2', 'Did it stick?'),
      questions(`learn-${id}`, L.check, (right, of) => {
        store.answered(`learn-${id}`, right === of);
        fill(
          result,
          h('strong', right === of ? 'All right. ' : 'Good that you tried. '),
          right === of
            ? 'One of these will come back in a few days, just when you begin to forget it.'
            : 'One of these will come back tomorrow, in your logbook. Look at the picture at the top once more before you go on.',
        );
      }),
      result,
    ),
    L.explain ? words(L) : null,
  );
  rest.push(check);
  if (L.own)
    rest.push(
      section(
        'On your own computer',
        '.desk.ownband',
        h('h2', 'On your own computer'),
        h('p', md(L.own.needs)),
        h(
          'ol.owns',
          L.own.cmds.map(([c, t]) =>
            h(
              'li',
              h(
                'div',
                h('code', c),
                h(
                  'button.more',
                  { type: 'button', 'aria-label': `Copy: ${c}`, onclick: (e) => copy(c, e.currentTarget) },
                  'Copy',
                ),
              ),
              h('p', md(t)),
            ),
          ),
        ),
      ),
    );
  const about = h(
    'section.wrap.band.lastband',
    h('div', h('h2', 'Words from this lesson'), wordlist(L.words)),
    h(
      'div',
      L.more ? h('p', 'Read more: ', h('a', { href: L.more[1], target: '_blank', rel: 'noopener' }, L.more[0])) : null,
      h('div.row', next, h('a.btn.line', { href: '#learn' }, 'The whole path')),
    ),
  );
  const fig = top ? keep(figure(top)) : null;
  const wide = !L.fig || top.at;
  const like = L.like ? h('p.like', md(L.like)) : null;
  const intro = h(
    'section.wall.wrap.lessontop',
    h('p.crumb', h('a', { href: `#learn` }, `Stage ${S.n}: ${S.name}`), `, lesson ${n + 1} of ${S.lessons.length}`),
    h(
      `div.lessong${wide ? '.wide' : ''}`,
      h(
        'div',
        h('h1', L.title),
        h('p.ask', md(L.problem)),
        L.is.map((p) => h('p', md(p))),
        top ? like : null,
      ),
      top ? h('div', L.fig ? null : h('h2', top.title), fig) : h('div.aside', like),
    ),
    h(
      'nav.jump',
      { 'aria-label': 'In this lesson' },
      parts
        .filter(([label]) => label)
        .map(([label, s]) =>
          h(
            'button',
            {
              type: 'button',
              onclick: () => {
                s.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' });
                s.focus({ preventScroll: true });
              },
            },
            label,
          ),
        ),
    ),
  );
  const el = h('article', intro, rest, about);
  // Words from this lesson are listed at the end, and those from the lessons before are known by now.
  const known = LESSONS.slice(0, Math.max(0, LESSONS.indexOf(L) - 6)).flatMap((x) => x.words);
  explain(el, {
    not: [
      ...L.words,
      ...Object.keys(WORDS).filter((k) => WORDS[k][2] === L.id),
      ...known,
      'server',
      'request',
      'response',
    ],
  });
  store.visit(`learn-${id}`);
  attr(el, 'data-lesson', id);
  return {
    el,
    title: L.title,
    destroy: () => kill.forEach((f) => f?.()),
  };
}
