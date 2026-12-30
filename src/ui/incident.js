// The incident room: a page, a system in trouble, a clock, and afterwards an
// honest look at which of your moves mattered.

import { h, fill, add, md, put, attr, icon, copy } from './dom.js';
import { Board, annunciator } from './board.js';
import { Chart, mmss } from './chart.js';
import { Terminal } from './terminal.js';
import { Live } from './live.js';
import { moodOf, frame } from './frame.js';
import { potoo } from './potoo.js';
import { seg, SURE } from './widgets.js';
import { inspector } from './inspector.js';
import { clock, age } from '../shell/format.js';
import { incident, PLACES, CAUSES } from '../content/incidents.js';
import { byId } from '../content/experiments.js';
import { stageOf, after } from '../content/path.js';
import { place } from './lesson.js';
import { explain as markWords } from './words.js';
import {
  untilPaged,
  healthy,
  play,
  whatIf,
  movesOf,
  damage,
  amount,
  judge,
  named as judgedAs,
  placeName,
  causeName,
  draft,
  LIMIT,
} from '../content/desk.js';
import { slice } from '../engine/index.js';
import * as store from './store.js';

const WATCH = [
  ['good', 'Good requests', '%', 1],
  ['user.p99', 'Slowest 1%', 'ms'],
  ['rps', 'Visitors per second', ''],
  ['web.busy', 'web: workers busy', '%', 1],
  ['web.util', 'web: CPU', '%', 1],
  ['catalog.p99', 'catalog: slowest 1%', 'ms'],
  ['checkout.fail', 'checkout: failing', '%', 1],
  ['checkout.busy', 'checkout: workers busy', '%', 1],
  ['db.util', 'Database: CPU', '%', 1],
  ['db.asked', 'Database: queries asked per second', ''],
  ['db.want', 'Database: connections wanted', ''],
  ['redis.hit', 'Redis: hit rate', '%', 1],
  ['pay.arr', 'Payments: calls per second', ''],
  ['pay.fail', 'Payments: failing', '%', 1],
  ['queue.age', 'Queue: age of the oldest', 'dur'],
  ['restarts', 'Restarts, total', ''],
  ['pending', 'Pods with nowhere to run', ''],
  ['web.pods', 'web: pods', ''],
  ['catalog.pods', 'catalog: pods', ''],
];

export function incidentPage(id) {
  const inc = incident(id);
  const live = new Live(inc.scn, { speed: 1 });
  const page = h('article.inc');
  const kill = [];
  untilPaged(live.w, inc);
  live.f = frame(live.w);
  const paged = live.w.t;
  const state = { hyp: null, hints: 0, healed: null, over: false, notes: [], typed: [] };
  const share = (over = false) => {
    const { hyp, hints, healed, notes, typed } = state;
    store.share({ id: inc.id, t: live.w.t, paged, healed, over, hyp, hints, notes, typed, acts: live.log });
  };

  function briefing() {
    const big = potoo(116, 'calm');
    setTimeout(() => attr(big, 'data-mood', inc.calm ? 'watch' : 'page'), 700);
    fill(
      page,
      h(
        'section.desk.wrap.band.brief',
        h(
          'div.phone',
          h('div.lcd', h('div', clock(paged)), h('b', inc.calm ? 'Message' : 'Page'), h('p', inc.page)),
          h('div.pbtn', h('i'), h('i'), h('i')),
        ),
        h(
          'div',
          big,
          h('h1', inc.title),
          h('p.ask', inc.brief),
          h(
            'p',
            `You are on call. The system on the board is live and the clock is running. Look around, write down what you think it is, then act. ${inc.over ? 'It is over when the thing they complain about has stopped happening.' : 'When visitors have been fine for 45 seconds, it is over.'}`,
          ),
          h(
            'div.row',
            h('button.btn', { type: 'button', onclick: room }, 'Take the page'),
            h('a.btn.line', { href: '#incidents' }, 'Not now'),
          ),
          stageOf(inc.id)?.n === 8 && !store.beaten('nobody-can-buy')
            ? h(
                'p.small',
                'Your first time on call? ',
                h('a', { href: '#learn-incident' }, 'Do one together first'),
                '.',
              )
            : null,
          h('p.small', `Level ${inc.level}. About ${inc.minutes} minutes. Nothing here can break anything real.`),
        ),
      ),
    );
  }

  function room() {
    const f0 = live.f;
    const board = new Board({ onpick: (k) => insp.open(k, live.w) });
    const alarms = annunciator();
    const bird = potoo(40, moodOf(f0));
    kill.push(() => board.destroy());
    const insp = inspector({
      run: (c) => {
        show('term');
        term.run(c);
      },
    });
    const t = h('b.clk');
    const since = h('span');
    const now = h('b.now');
    const pace = seg(
      'Speed of time',
      [
        [0, 'Pause'],
        [1, '1x'],
        [4, '4x'],
      ],
      1,
      (v) => live.pace(v),
    );
    const over = h(
      'div.over',
      { hidden: true },
      h('p', h('strong', inc.over || 'Visitors have been fine for 45 seconds.'), ' Is it really over?'),
      h(
        'div.row',
        h('button.btn.small', { type: 'button', onclick: () => debrief(true) }, 'Close the incident'),
        h(
          'button.btn.line.small',
          {
            type: 'button',
            onclick: () => {
              state.over = true;
              over.hidden = true;
            },
          },
          'Keep watching',
        ),
      ),
    );
    const span = 480;
    const paper = (w, small = true) =>
      new Chart({ secs: span, unit: w[2], max: w[3], label: w[1], series: [], small, until: span });
    const c1 = paper(inc.metric ? [inc.metric[0], inc.metric[1], inc.metric[2]] : WATCH[0]);
    const c2 = paper(WATCH[1]);
    let w3 = WATCH[8];
    let c3 = paper(w3);
    kill.push(() => {
      c1.destroy();
      c2.destroy();
      c3.destroy();
    });
    const pick = h(
      'select',
      {
        id: 'watch3',
        'aria-label': 'Third chart',
        onchange: (e) => {
          w3 = WATCH[+e.target.value];
          const n = paper(w3);
          c3.root.replaceWith(n.root);
          c3.destroy();
          c3 = n;
          draw();
        },
      },
      WATCH.map((x, i) => h('option', { value: String(i), selected: i === 8 }, x[1])),
    );
    const draw = () => {
      const a = Math.max(-60, live.w.t - span + 20);
      const cut = (k) => slice(live.w, k, a, live.w.t);
      for (const [c, k] of [
        [c1, inc.metric?.[0] || 'good'],
        [c2, 'user.p99'],
        [c3, w3[0]],
      ]) {
        const d = cut(k);
        c.until = d.length;
        c.series = [{ data: d, ink: 'k1' }];
        c.render();
      }
    };
    const term = new Terminal({
      world: () => live.w,
      act: (acts, line) => live.act(acts, line),
      typed: (line) => {
        state.typed.push([live.w.t, line]);
        setTimeout(share, 0);
      },
      hello: 'Type help for what is here. Tab completes. Everything you change is written down for the debrief.',
      chips: ['alerts', 'git log', 'kubectl get pods', 'kubectl get events', 'help'],
    });

    const sel = (nm, l, opts) =>
      h(
        'label',
        h('span', l),
        h(
          'select',
          { id: `h-${nm}` },
          h('option', { value: '' }, 'Not sure yet'),
          opts.map(([v, s]) => h('option', { value: v }, s)),
        ),
      );
    const where = sel('where', 'It starts in', PLACES);
    const cause = sel('cause', 'It is', CAUSES);
    let conf = 50;
    const said = h('p.said.small');
    const hyp = h(
      'form.hyp',
      {
        onsubmit: (e) => {
          e.preventDefault();
          const a = where.lastChild.value;
          const b = cause.lastChild.value;
          if (!a || !b) {
            put(said, 'Pick both. A wrong guess written down is worth more than a right one you remember later.');
            return;
          }
          state.hyp = { where: a, cause: b, conf, t: live.w.t };
          state.notes.push([
            live.w.t,
            `Hypothesis: ${PLACES.find((x) => x[0] === a)[1]}, ${CAUSES.find((x) => x[0] === b)[1].toLowerCase()} (${conf}% sure)`,
          ]);
          share();
          put(said, `Written down at ${clock(live.w.t)}. Change it whenever you learn something.`);
        },
      },
      h('h3', 'What do you think it is?'),
      where,
      cause,
      h(
        'div',
        h('span', 'How sure?'),
        seg('How sure are you?', SURE, 50, (v) => {
          conf = v;
        }),
      ),
      h('button.btn.small', 'Write it down'),
      said,
    );
    const hintbox = h('ol.hints');
    const hint = h(
      'button.btn.line.small',
      {
        type: 'button',
        onclick: () => {
          if (state.hints < 3) {
            hintbox.append(h('li', md(inc.hints[state.hints])));
            state.hints++;
            state.notes.push([live.w.t, `Asked for hint ${state.hints}`]);
            put(hint, state.hints < 3 ? 'Another hint' : 'No more hints');
            hint.disabled = state.hints >= 3;
          }
        },
      },
      'Give me a hint',
    );
    const think = h(
      'div.think',
      hyp,
      h(
        'div.hintbox',
        hintbox,
        h(
          'div.row',
          hint,
          h('button.btn.line.small', { type: 'button', onclick: () => debrief(false) }, 'Show me the answer'),
        ),
      ),
    );

    const panes = {
      board: h('div.pane.wall', alarms.el, board.root, insp.el),
      term: h('div.pane.p-term', term.root),
      charts: h('div.pane.p-charts', c1.root, c2.root, h('div', pick, c3.root)),
      think: h('div.pane', think),
    };
    const tabs = h(
      'div.tabs',
      { role: 'tablist' },
      [
        ['board', 'Board'],
        ['term', 'Terminal'],
        ['charts', 'Charts'],
        ['think', 'Think'],
      ].map(([k, n]) => h('button', { type: 'button', role: 'tab', 'data-p': k, onclick: () => show(k) }, n)),
    );
    const show = (k) => {
      attr(roomEl, 'data-pane', k);
      [...tabs.children].forEach((b) => attr(b, 'aria-selected', b.dataset.p === k));
    };
    const bar = h(
      'div.bar.wrap',
      bird,
      h('div', t, since),
      h('div.barnow', now, h('span', inc.metric ? 'oldest email' : 'good requests')),
      pace,
      h(
        'button.btn.line.small',
        {
          type: 'button',
          onclick: () => {
            for (let i = 0; i < 6; i++) live.step(5);
          },
        },
        icon('fast', 16),
        '30 s',
      ),
    );
    const roomEl = h(
      'div.room',
      bar,
      tabs,
      over,
      h('div.grid', panes.board, h('div.side', panes.term, panes.charts, panes.think)),
    );
    fill(page, roomEl);
    show('board');
    scrollTo(0, 0);

    live.onframe = (f, w) => {
      board.update(f);
      alarms.update(f);
      attr(bird, 'data-mood', moodOf(f));
      put(t, clock(w.t));
      put(since, `${mmss(w.t - paged)} since the page`);
      put(now, inc.metric ? age(f.queue.age) : f.good > 0.9995 ? '100%' : `${(f.good * 100).toFixed(1)}%`);
      attr(now, 'data-bad', inc.metric ? f.queue.age > 60 : f.good < 0.99);
      if (w.t % 2 === 0 || !live.timer) draw();
    };
    live.onstep = (w) => {
      if (w.t % 5 === 0) share();
      if (w.t <= paged + 20) return;
      if (healthy(w, inc)) {
        state.healed ??= w.t;
        if (!state.over && w.t - state.healed >= 5) over.hidden = false;
      } else {
        state.healed = null;
        over.hidden = true;
        state.over = false;
      }
      if (w.t >= LIMIT) {
        live.stop();
        debrief(state.healed !== null);
      }
    };
    share();
    live.onframe(live.f, live.w);
    live.play();
    kill.push(() => live.stop());
  }

  function debrief(closed) {
    live.stop();
    kill.splice(0).forEach((f) => f());
    live.onframe = null;
    live.onstep = null;
    const healed = closed && state.healed !== null;
    share(true);
    const w = live.w;
    const end = Math.min(LIMIT, Math.max(w.t, paged + 240));
    const M = inc.metric || ['good', 'good requests', '%'];
    // Everything typed that changed something, one entry per command.
    const moves = movesOf(live.log);
    const T = w.t;
    const lost = (x) => damage(inc, x, paged, T);
    const unit = (x) => amount(inc, x);
    const you = lost(w);
    const none = whatIf(inc, [], end);
    const ref = play(inc, inc.fix, end).w;
    const H = state.hyp;
    const verdict = judgedAs(inc, H);
    const named = verdict === 'yes';
    const half = verdict === 'half';
    store.finished({
      id: inc.id,
      healed,
      secs: healed ? state.healed - paged : null,
      cost: you,
      nothing: lost(none),
      conf: H?.conf,
      where: H?.where,
      cause: H?.cause,
      named,
      hints: state.hints,
    });

    const chart = new Chart({
      secs: end,
      unit: M[2],
      max: M[2] === '%' ? 1 : undefined,
      label: `${M[1][0].toUpperCase()}${M[1].slice(1)}`,
      series: [],
    });
    kill.push(() => chart.destroy());
    const base = [
      { name: 'you', data: slice(w, M[0], 0, T), ink: 'k1' },
      { name: 'if nobody had done anything', data: slice(none, M[0], 0, end), ink: 'k2' },
      { name: 'one good answer', data: slice(ref, M[0], 0, end), ink: 'k3' },
    ];
    chart.set(base);
    chart.mark(paged);
    const alt = h('p.alt.small', { role: 'status' });
    const replay = () => {
      const log = moves
        .filter((m) => m.on)
        .flatMap((m) => m.acts)
        .concat(live.log.filter((a) => !moves.some((m) => m.acts.includes(a))));
      const off = moves.filter((m) => !m.on).length;
      if (!off) {
        chart.set(base);
        put(alt, '');
        return;
      }
      const x = whatIf(
        inc,
        log.sort((a, b) => a.at - b.at),
        T,
      );
      const c = lost(x);
      chart.set([base[0], { name: 'without what you switched off', data: slice(x, M[0], 0, T), ink: 'k3' }, base[1]]);
      put(alt, `Without ${off === 1 ? 'that' : 'those'}: ${unit(c)}. With: ${unit(you)}.`);
    };
    const effect = (m) => judge(inc, live.log, m, you, paged, T);
    const list = moves.length
      ? h(
          'ul.moves',
          moves.slice(0, 14).map((m) => {
            const e = effect(m);
            return h(
              'li',
              { 'data-e': e[0] },
              h(
                'label',
                h('input', {
                  type: 'checkbox',
                  checked: true,
                  onchange: (ev) => {
                    m.on = ev.target.checked;
                    replay();
                  },
                }),
                h('span.tm', clock(m.at)),
                h('code', m.line),
              ),
              h('span', e[1]),
            );
          }),
        )
      : h('p', 'You changed nothing. That is a decision too, and the orange line shows what it costs.');

    const p = placeName;
    const c = causeName;
    const judged = !H
      ? 'You did not write down what you thought it was. Next time, do it before the first command that changes anything. It is the only way to find out how good your instinct is.'
      : named
        ? `You wrote ${p(H.where)}, ${c(H.cause)}, ${mmss(H.t - paged)} after the page, ${H.conf}% sure. That is right.`
        : `You wrote ${p(H.where)}, ${c(H.cause)}, ${H.conf}% sure. ${half ? 'Half of that is right. ' : ''}It was ${p(inc.where[0])}, ${c(inc.cause[0])}.`;
    const pm = draft(inc, w, { paged, healed: healed ? state.healed : null, moves, notes: state.notes });
    const area = h('textarea', { id: 'pm', rows: 16, spellcheck: false });
    area.value = pm;
    const next = place(after(`incident-${inc.id}`)) || { name: 'You have reached the end of the path', href: '#learn' };
    const S = stageOf(inc.id);

    fill(
      page,
      h(
        'section.wall.wrap.deb',
        h(
          'div',
          h(
            'p.crumb',
            S
              ? [h('a', { href: '#learn' }, `Stage ${S.n}: ${S.name}`), ', incident']
              : h('a', { href: '#incidents' }, 'Incidents'),
          ),
          h('h1', healed ? `Over in ${mmss(state.healed - paged)}` : inc.title),
          h(
            'p.ask',
            healed
              ? inc.metric
                ? 'The emails are going out again.'
                : `Between the page and now, visitors lost the equivalent of ${unit(you)} of complete outage. Doing nothing would have cost ${unit(lost(none))}.`
              : 'It was still going when you stopped. Here is what it was.',
          ),
          h('p', judged),
        ),
        chart.root,
      ),
      h(
        'section.wrap.band.did',
        h('h2', 'Which of your moves mattered?'),
        moves.length
          ? h(
              'p',
              'Each one was tested by replaying the whole incident without it. Switch some off to see that version of today.',
            )
          : null,
        list,
        alt,
      ),
      h(
        'section.desk.wrap.band.was',
        h(
          'div',
          h('h2', 'What it was'),
          h('p.ask', md(inc.what)),
          h('h3', 'The clue'),
          h('p', md(inc.tell)),
          h('p.lesson', inc.lesson),
        ),
        h(
          'div',
          h('h3', 'One good answer'),
          h(
            'ol.cmds',
            inc.fix.map(([, x]) => h('li', h('code', x.replace(/\{\w+:([^}]+)\}/, '<$1>')))),
          ),
          inc.also?.length
            ? [
                h('h3', 'This also works'),
                h(
                  'ul',
                  inc.also.map((x) => h('li', x.say)),
                ),
              ]
            : null,
          h('h3', 'Tempting, and no help'),
          h(
            'ul',
            inc.wrong.map((x) => h('li', x.say)),
          ),
        ),
      ),
      h(
        'section.wrap.band.prev',
        h(
          'div',
          h('h2', 'So that it does not come back'),
          h(
            'ul',
            inc.prevent.map((x) => h('li', md(x))),
          ),
          h('h3', 'The ideas behind it'),
          h(
            'ul',
            inc.next.map((x) => h('li', h('a', { href: `#${x}` }, byId(x).title))),
          ),
          inc.more
            ? h(
                'p.small',
                'It happens to everyone: ',
                h('a', { href: inc.more[1], target: '_blank', rel: 'noopener' }, inc.more[0]),
              )
            : null,
        ),
        h(
          'div',
          h('label', { for: 'pm' }, h('h2', 'Write it up')),
          h(
            'p',
            'The timeline is filled in. The rest is the part that teaches. In Claude Code, ',
            h('code', '/postmortem'),
            ' reads your draft and asks what a good reviewer would ask.',
          ),
          area,
          h(
            'div.row',
            h(
              'button.btn.small',
              { type: 'button', onclick: (e) => copy(area.value, e.currentTarget) },
              'Copy as Markdown',
            ),
          ),
        ),
      ),
      h(
        'section.wrap.band.onward',
        h('div', h('p.soft', 'Next on the path'), h('h2', h('a', { href: next.href }, next.name))),
        h(
          'div.row',
          h('a.btn', { href: next.href }, 'Go on', icon('next')),
          h(
            'button.btn.line',
            {
              type: 'button',
              onclick: () => {
                dispatchEvent(new Event('hashchange')); // the same address, from the start
              },
            },
            icon('redo'),
            'Try this one again',
          ),
        ),
      ),
    );
    markWords(page, { seen: new Set(['server', 'request', 'response', 'incident']) });
    scrollTo(0, 0);
    void add;
  }
  briefing();
  store.visit(`incident-${inc.id}`);
  return {
    el: page,
    title: inc.title,
    destroy() {
      live.stop();
      kill.splice(0).forEach((f) => f());
    },
  };
}
