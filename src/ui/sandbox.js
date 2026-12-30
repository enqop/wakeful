// The whole system with every switch exposed, and no question asked.

import { h, put, attr } from './dom.js';
import { Board, annunciator } from './board.js';
import { Chart } from './chart.js';
import { Terminal } from './terminal.js';
import { Live } from './live.js';
import { moodOf } from './frame.js';
import { inspector } from './inspector.js';
import { seg } from './widgets.js';
import { narrate } from '../content/narrate.js';
import { clock } from '../shell/format.js';
import { slice } from '../engine/index.js';

export const TRIPS = {
  node: ['Kill a machine', 'it loses power', (w) => ({ do: 'killNode', i: 0, n: w.t })],
  pay: [
    'Slow the payments',
    '8 seconds per card',
    (w) => ({ do: 'pay', slow: w.pay.slow > 1 ? 1 : 45 }),
    (w) => w.pay.slow > 1,
  ],
  flush: ['Empty the cache', 'redis-cli flushall', () => ({ do: 'flush' })],
  surge: [
    'Sell a big show',
    '4 times the visitors',
    (w) => (w.users.surges.length ? { do: 'patch', path: 'users.surges', val: [] } : { do: 'surge', x: 4, ramp: 25 }),
    (w) => w.users.surges.length > 0,
  ],
  wall: [
    'Close the firewall',
    'to the database',
    (w) => ({ do: 'aws', key: 'db_allow_from_nodes', val: !w.aws.db_allow_from_nodes }),
    (w) => !w.aws.db_allow_from_nodes,
  ],
  lock: [
    'Take a lock',
    'and go to lunch',
    (w) =>
      w.db.lock
        ? { do: 'killQuery', which: 'holder' }
        : { do: 'lock', blocks: ['catalog', 'checkout'], table: 'events' },
    (w) => !!w.db.lock,
  ],
  bad: [
    'Ship a bad release',
    'forty queries per page',
    (w) => ({
      do: 'merge',
      author: 'dana',
      msg: 'catalog 4.3.0: show seat availability',
      apps: { catalog: { image: w.git.work.apps.catalog.image === '4.3.0' ? '4.2.0' : '4.3.0' } },
    }),
    (w) => w.live.catalog.image === '4.3.0',
  ],
  poison: ['Break three emails', 'they crash the worker', () => ({ do: 'poison', n: 3 })],
  // These need a gateway in front of web.
  sick: [
    'Make one pod fail fast',
    'a 500 in a millisecond',
    (w) => (ill(w) ? { do: 'well' } : { do: 'ill', kind: 'fail', i: 1 }),
    (w) => ill(w),
    true,
  ],
  crash: ['Crash one web pod', 'its process, not its machine', () => ({ do: 'ill', kind: 'down', i: 2 }), null, true],
  least: [
    'Prefer the least busy pod',
    'instead of taking turns',
    (w) => ({ do: 'door', ...w.gw.spec, lb: w.gw.spec.lb === 'least' ? 'turn' : 'least' }),
    (w) => w.gw?.spec.lb === 'least',
    true,
  ],
  typo: [
    'Send 10% to a typo',
    'web-nxt instead of web-next',
    (w) => ({ do: 'door', ...w.gw.spec, next: 'web-nxt', weight: w.gw.spec.weight ? 0 : 10 }),
    (w) => w.gw?.spec.weight > 0,
    true,
  ],
};
const ill = (w) => w.pods.some((p) => p.ill === 'fail');
export function trips(keys, live) {
  const el = h(
    'div.trips',
    keys.map((k) => {
      const [a, b, f, on] = TRIPS[k];
      return h(
        'button.trip',
        { type: 'button', 'data-t': k, 'aria-pressed': on ? 'false' : null, onclick: () => live.act(f(live.w)) },
        h('i'),
        h('b', a),
        h('span', b),
      );
    }),
  );
  el.update = (w) => {
    [...el.children].forEach((b) => {
      const [, , , on, gate] = TRIPS[b.dataset.t];
      if (gate) b.hidden = !w.gw;
      if (on) attr(b, 'aria-pressed', on(w));
      if (b.dataset.t === 'node') b.disabled = w.nodes.filter((n) => n.deadAt === null).length < 2;
    });
  };
  return el;
}

export function sandboxPage() {
  const live = new Live({}, { speed: 2 });
  const alarms = annunciator();
  const insp = inspector({ run: (c) => term.run(c) });
  const now = h('p.tellnow');
  const t = h('b.clk');
  const T = trips(Object.keys(TRIPS), live);
  const board = new Board({
    onpick: (k) => insp.open(k),
    reveal: true,
    head: h('div', h('h1', 'Sandbox'), now),
    controls: null,
  });
  const term = new Terminal({
    world: () => live.w,
    act: (a, l) => live.act(a, l),
    hello: 'Everything on the board is behind this prompt. Type help.',
    chips: ['help', 'kubectl get pods', 'git log', 'slo', 'trace buy --slow'],
  });
  const front = seg(
    'What stands in front of web',
    [
      ['', 'AWS only'],
      ['nginx', 'NGINX'],
      ['traefik', 'Traefik'],
    ],
    '',
    (v) => live.act({ do: 'door', engine: v || null }),
  );
  const S = 300;
  const c1 = new Chart({ secs: S, unit: '%', max: 1, label: 'Good requests', small: true });
  const c2 = new Chart({ secs: S, unit: 'ms', label: 'The slowest 1% wait', small: true });
  const c3 = new Chart({ secs: S, unit: '', label: 'Queries sent to the database per second', small: true });
  const el = h(
    'article',
    h(
      'section.wall.wrap',
      alarms.el,
      h(
        'div.sbar',
        t,
        seg(
          'Speed of time',
          [
            [0, 'Pause'],
            [1, '1x'],
            [2, '2x'],
            [10, '10x'],
          ],
          2,
          (v) => live.pace(v),
        ),
        h('div.pickdoor', h('span', 'In front of web'), front),
        h(
          'button.btn.line.small',
          {
            type: 'button',
            onclick: () => {
              front.set('');
              live.reset();
            },
          },
          'Start over',
        ),
      ),
      board.root,
      insp.el,
      T,
    ),
    h('section.desk.wrap.band', h('div.sgrid', term.root, h('div.p-charts', c1.root, c2.root, c3.root))),
  );
  live.onframe = (f, w) => {
    board.update(f);
    alarms.update(f);
    T.update(w);
    put(t, clock(w.t));
    put(now, narrate(w, f));
    attr(document.querySelector('.brand .potoo'), 'data-mood', moodOf(f));
    const a = Math.max(-60, w.t - S + 10);
    for (const [c, k] of [
      [c1, 'good'],
      [c2, 'user.p99'],
      [c3, 'db.asked'],
    ]) {
      const d = slice(w, k, a, w.t);
      c.until = d.length;
      c.series = [{ data: d, ink: 'k1' }];
      c.render();
    }
  };
  live.onframe(live.f, live.w);
  live.play();
  return {
    el,
    title: 'Sandbox',
    destroy() {
      live.stop();
      board.destroy();
      c1.destroy();
      c2.destroy();
      c3.destroy();
      attr(document.querySelector('.brand .potoo'), 'data-mood', 'calm');
    },
  };
}
