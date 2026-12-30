// What you predicted, how sure you were, and what is due for another look.

import { h, fill, md, copy, put } from './dom.js';
import { answers } from './widgets.js';
import { byId, EXPERIMENTS } from '../content/experiments.js';
import { incident, INCIDENTS } from '../content/incidents.js';
import { question, lesson, LESSONS } from '../content/path.js';
import { firsts as firstTries, overconfidence } from '../content/book.js';
import * as store from './store.js';

const day = (t) => new Date(t).toLocaleDateString('en', { day: 'numeric', month: 'short' });

function dial(cal) {
  const S = 300;
  const P = 38;
  const X = (v) => P + (v / 100) * (S - P - 10);
  const Y = (v) => S - P - (v / 100) * (S - P - 10);
  return h(
    'svg',
    {
      viewBox: `0 0 ${S} ${S}`,
      class: 'cal',
      role: 'img',
      'aria-label':
        cal.map((c) => `When ${c.conf}% sure, right ${c.right} of ${c.n} times`).join('. ') || 'No predictions yet',
    },
    [0, 25, 50, 75, 100].map((v) => [
      h('line', { class: 'gr', x1: X(v), x2: X(v), y1: Y(0), y2: Y(100) }),
      h('line', { class: 'gr', x1: X(0), x2: X(100), y1: Y(v), y2: Y(v) }),
      h('text', { class: 'ax', x: X(v), y: S - 18, 'text-anchor': 'middle' }, String(v)),
      h('text', { class: 'ax', x: P - 7, y: Y(v) + 4, 'text-anchor': 'end' }, String(v)),
    ]),
    h('line', { class: 'ideal', x1: X(0), y1: Y(0), x2: X(100), y2: Y(100) }),
    h('text', { class: 'ax', x: X(50), y: S - 2, 'text-anchor': 'middle' }, 'how sure you were, %'),
    h('text', { class: 'ax', x: X(2), y: 12 }, 'how often you were right, %'),
    cal.map((c) => [
      h('line', { class: 'gap', x1: X(c.conf), x2: X(c.conf), y1: Y(c.conf), y2: Y((c.right / c.n) * 100) }),
      h('circle', { class: 'pt', cx: X(c.conf), cy: Y((c.right / c.n) * 100), r: Math.min(15, 6 + c.n) }),
      h(
        'text',
        { class: 'ptn', x: X(c.conf), y: Y((c.right / c.n) * 100) + 4.5, 'text-anchor': 'middle' },
        String(c.n),
      ),
    ]),
  );
}

/** The question behind an entry: from an experiment, a lesson or a stage. */
const ask = (id, b) => {
  const e = byId(id);
  return e
    ? { q: e.quiz.q, options: e.quiz.options, answer: e.quiz.answer, why: () => e.quiz.why, title: e.title, hash: id }
    : question(id, b.quiz[id].step);
};

export function logbookPage() {
  const el = h('article');
  const draw = () => {
    const b = store.get();
    const cal = store.calibration();
    const firsts = firstTries(b).filter((p) => byId(p.id));
    const right = firsts.filter((p) => p.right).length;
    const due = store
      .due()
      .map((id) => [id, ask(id, b)])
      .filter(([, q]) => q);
    const taught = LESSONS.filter((l) => b.quiz[`learn-${l.id}`]);
    const said = Object.entries(b.said || {}).filter(([id]) => lesson(id));
    const n = cal.reduce((s, c) => s + c.n, 0);
    const over = overconfidence(cal);
    const verdict =
      over === null
        ? 'After about five predictions, this shows whether you know what you know.'
        : over > 0.12
          ? 'You are surer than you should be. In an incident, that is what makes people restart the wrong thing.'
          : over < -0.12
            ? 'You know more than you give yourself credit for. Say it aloud sooner.'
            : 'When you say you are sure, you can be believed. That is rarer than knowing the answers.';
    const paste = h('textarea', { id: 'paste', rows: 3, placeholder: 'Paste a logbook here' });
    const msg = h('p.small', { role: 'status' });
    fill(
      el,
      h(
        'section.wall.wrap.intro',
        h('h1', 'Logbook'),
        h(
          'p.ask',
          n || taught.length
            ? `${taught.length} of ${LESSONS.length} lessons. ${firsts.length} of ${EXPERIMENTS.length} experiments, ${right} called correctly on the first try. ${new Set(b.incidents.filter((x) => x.healed).map((x) => x.id)).size} of ${INCIDENTS.length} incidents closed.`
            : 'Every prediction you make is written down here, with how sure you were. It fills up as you go.',
        ),
      ),
      due.length
        ? h(
            'section.desk.wrap.band',
            h('h2', due.length === 1 ? 'One question is due again' : `${due.length} questions are due again`),
            h(
              'p',
              'You answered these a while ago. Answering from memory, just as it starts to fade, is what makes it stay.',
            ),
            h(
              'div.dues',
              due.slice(0, 4).map(([id, e]) => {
                const out = h('p', { hidden: true });
                const a = answers(`due-${id}`, e.options.map(md), (k) => {
                  a.reveal(e.answer, 'The better answer');
                  fill(out, md(e.why(k)));
                  out.hidden = false;
                  store.answered(id, k === e.answer);
                });
                return h('div', h('p.ask', md(e.q)), a, out, h('p.small', h('a', { href: `#${e.hash}` }, e.title)));
              }),
            ),
          )
        : null,
      h(
        'section.wrap.band.calb',
        h(
          'div',
          h('h2', 'Do you know what you know?'),
          h('p', verdict),
          h(
            'p.soft.small',
            'On the diagonal, 75% sure means right three times in four. Below it you were too sure, above it too modest. The number in each dot is how many predictions it stands for.',
          ),
        ),
        h('div.paper', dial(cal)),
      ),
      said.length
        ? h(
            'section.wrap.band.saids',
            h('h2', 'In your own words'),
            h('p.soft', 'Read an old one before you look at the lesson again. What would you say differently today?'),
            h(
              'div.dues',
              said
                .sort((p, q) => q[1].at - p[1].at)
                .map(([id, x]) =>
                  h(
                    'blockquote',
                    h('p', x.text),
                    h('footer', `${day(x.at)}, `, h('a', { href: `#learn-${id}` }, lesson(id).title)),
                  ),
                ),
            ),
          )
        : null,
      h(
        'section.wrap.band.log',
        h('h2', 'Everything so far'),
        firsts.length || b.incidents.length || taught.length
          ? h(
              'div.scroll',
              h(
                'table',
                h(
                  'thead',
                  h(
                    'tr',
                    ['When', 'What', 'How sure', 'Result'].map((x) => h('th', x)),
                  ),
                ),
                h(
                  'tbody',
                  [
                    ...taught.map((l) => {
                      const q = b.quiz[`learn-${l.id}`];
                      return [
                        q.at,
                        h('a', { href: `#learn-${l.id}` }, l.title),
                        '',
                        q.right ? 'learned' : 'coming back soon',
                      ];
                    }),
                    ...firsts.map((p) => [
                      p.at,
                      h('a', { href: `#${p.id}` }, byId(p.id).title),
                      `${p.conf}%`,
                      p.right ? 'called it' : 'surprised you',
                    ]),
                    ...b.incidents
                      .filter((x) => incident(x.id))
                      .map((x) => [
                        x.at,
                        h('a', { href: `#incident-${x.id}` }, incident(x.id).title),
                        x.conf ? `${x.conf}%` : 'did not say',
                        `${x.healed ? `over in ${Math.floor(x.secs / 60)}:${String(x.secs % 60).padStart(2, '0')}` : 'not solved'}${x.conf ? (x.named ? ', named the cause' : ', named something else') : ''}`,
                      ]),
                  ]
                    .sort((p, q) => q[0] - p[0])
                    .map((r) => h('tr', h('td', day(r[0])), h('td', r[1]), h('td', r[2]), h('td', r[3]))),
                ),
              ),
            )
          : h('p', h('a', { href: '#learn' }, 'Begin with the first lesson')),
      ),
      h(
        'section.desk.wrap.band',
        h('h2', 'It is yours'),
        h(
          'p',
          'The logbook stays in this browser. Copy it to move it to another one, or run Potoo with `npm start` and it is also saved in `.potoo/logbook.json`, where Claude Code can read it.'.replaceAll(
            '`',
            '',
          ),
        ),
        h(
          'div.row',
          h(
            'button.btn.small',
            { type: 'button', onclick: (e) => copy(JSON.stringify(store.get()), e.currentTarget) },
            'Copy my logbook',
          ),
          h(
            'button.btn.line.small',
            {
              type: 'button',
              onclick: (e) => {
                if (e.currentTarget.dataset.sure) {
                  store.wipe();
                  draw();
                } else {
                  e.currentTarget.dataset.sure = '1';
                  put(e.currentTarget, 'Press again to erase everything');
                }
              },
            },
            'Erase it',
          ),
        ),
        h('label', { for: 'paste', class: 'sr' }, 'Paste a logbook'),
        paste,
        h(
          'div.row',
          h(
            'button.btn.line.small',
            {
              type: 'button',
              onclick: () => {
                try {
                  store.take(paste.value);
                  draw();
                } catch {
                  put(msg, 'That does not look like a Potoo logbook.');
                }
              },
            },
            'Add it to mine',
          ),
        ),
        msg,
      ),
    );
  };
  draw();
  return { el, title: 'Logbook', destroy() {} };
}
