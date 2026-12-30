// Follow a request: one page view, hop by hop, with its addresses, its
// milliseconds and what breaks at each step.

import { h, fill, md, put, attr, icon } from './dom.js';
import { Board } from './board.js';
import { frame } from './frame.js';
import { run } from '../engine/index.js';
import { HOPS } from '../content/hops.js';
import { byId } from '../content/experiments.js';
import { ms } from '../shell/format.js';
import { shown } from './terminal.js';

const at = (t, a) => ({ at: t, ...a });
const p = (path, val) => ({ do: 'patch', path, val });
const WORLDS = [
  ['well', 'Everything is fine', {}],
  ['gate', 'NGINX stands in front of web', { setup: [{ do: 'config', door: { engine: 'nginx' } }] }],
  ['cold', 'The cache is empty', { events: [at(20, { do: 'flush' })] }],
  [
    'wall',
    'A firewall rule is missing',
    { events: [at(5, { do: 'aws', key: 'db_allow_from_nodes', val: false }), at(5, { do: 'flush' })] },
  ],
  [
    'busy',
    'Three times the visitors',
    {
      setup: [
        {
          do: 'config',
          apps: { catalog: { replicas: 9 } },
          infra: { db_instance_class: 'db.r7g.2xlarge', node_count: 4 },
        },
      ],
      events: [at(0, { do: 'surge', x: 3.1, ramp: 10 })],
    },
  ],
  ['cert', 'The certificate has expired', { setup: [p('cert.expiresAt', 10)] }],
];

export function requestPage() {
  let w;
  let i = 0;
  let deep = false;
  const board = new Board({
    gauges: false,
    machines: false,
    change: false,
    onpick: (k) => {
      const j = hops().findIndex((x) => x.at === k);
      if (j >= 0) go(j);
    },
  });
  const hops = () => HOPS.filter((x) => (!x.miss || deep) && (!x.gate || w?.gw));
  const stop = () => hops().findIndex((x) => x.dead?.(w));
  const strip = h('div.strip', { role: 'tablist', 'aria-label': 'Hops' });
  const card = h('div.hop');
  const total = h('b');
  const say = h('span');
  const outs = h('div.outs');
  const sel = h(
    'select',
    { id: 'world', onchange: (e) => load(+e.target.value) },
    WORLDS.map(([, n], j) => h('option', { value: String(j) }, n)),
  );
  const miss = h('input', {
    type: 'checkbox',
    id: 'miss',
    onchange: (e) => {
      deep = e.target.checked;
      i = Math.min(i, hops().length - 1);
      draw();
    },
  });
  const el = h(
    'article',
    h(
      'section.wall.wrap',
      h(
        'div.rq',
        h(
          'div',
          h('h1', 'Follow a request'),
          h(
            'p.ask',
            'Somebody taps on an event. For the next few milliseconds their question travels through everything you will ever be paged for.',
          ),
        ),
        h(
          'div.rqset',
          h('label', { for: 'world' }, 'Today'),
          sel,
          h('label.ck', miss, h('span', 'This page is not in the cache')),
        ),
      ),
      board.root,
    ),
    h('section.wrap.band.rqb', h('div.tot', total, say), strip, card, outs),
  );

  function load(j) {
    w = run({ setup: [], ...WORLDS[j][2] }, [], 60);
    deep = ['cold', 'wall'].includes(WORLDS[j][0]) || deep;
    miss.checked = deep;
    board.update(frame(w));
    const s = stop();
    i = s >= 0 && i > s ? s : i;
    draw();
  }
  function go(j) {
    const s = stop();
    i = Math.max(0, Math.min(hops().length - 1, s >= 0 ? Math.min(j, s) : j));
    draw();
  }
  function draw() {
    const H = hops();
    const s = stop();
    const times = H.map((x) => x.ms(w));
    const upto = s < 0 ? H.length : s + 1;
    const sum = times.slice(0, upto).reduce((a, b) => a + b, 0);
    put(total, ms(sum));
    put(say, s >= 0 ? `, and then it stops: ${H[s].dead(w)}` : ' from the tap to the page');
    fill(
      strip,
      H.map((x, j) =>
        h(
          'button',
          {
            type: 'button',
            role: 'tab',
            'aria-selected': String(j === i),
            'data-dead': s >= 0 && j === s ? '1' : null,
            disabled: s >= 0 && j > s,
            style: { 'flex-grow': String(Math.max(0.35, Math.sqrt(times[j]))) },
            onclick: () => go(j),
          },
          h('b', x.tech.split(/[,:]/)[0]),
          h('span', ms(times[j])),
        ),
      ),
    );
    const x = H[i];
    const dead = x.dead?.(w);
    for (const k in board.el) board.el[k].el.classList.toggle('away', k !== x.at);
    fill(
      card,
      h(
        'div.hopt',
        h('p.soft', x.tech),
        h('h2', x.title),
        h('p', md(x.what)),
        h('p.breaks', h('strong', 'What breaks here. '), md(x.breaks)),
        h('p.small', 'Try it: ', h('a', { href: `#${x.learn}` }, byId(x.learn).title)),
      ),
      h(
        'div.env',
        { 'data-dead': dead ? '1' : null },
        h('div.stamp', h('b', ms(times[i])), h('span', 'here')),
        h(
          'dl',
          h('dt', 'From'),
          h('dd', x.from(w)),
          h('dt', 'To'),
          h('dd', x.to(w)),
          h('dt', 'Inside'),
          h('dd', x.asks),
        ),
        dead ? h('p.rts', dead) : null,
      ),
      h(
        'div.row',
        h('button.btn.line', { type: 'button', disabled: i === 0, onclick: () => go(i - 1) }, icon('back'), 'Back'),
        h(
          'button.btn',
          { type: 'button', disabled: i >= upto - 1, onclick: () => go(i + 1) },
          'Next hop',
          icon('next'),
        ),
      ),
    );
    fill(outs, shown(w, x.cmd));
    attr(card, 'data-k', x.id);
  }
  const key = (e) => {
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === 'ArrowRight') go(i + 1);
    if (e.key === 'ArrowLeft') go(i - 1);
  };
  addEventListener('keydown', key);
  load(0);
  return {
    el,
    title: 'Follow a request',
    destroy() {
      board.destroy();
      removeEventListener('keydown', key);
    },
  };
}
