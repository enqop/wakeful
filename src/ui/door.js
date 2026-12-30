// The front door: how NGINX, Traefik and Gateway API differ and fit together.
// Five things to play with, in the order in which the questions come up.

import { h, fill, add, md, put, attr, icon, calm } from './dom.js';
import { seg } from './widgets.js';
import { DIALECTS } from '../content/dialects.js';
import {
  INTENTS,
  specFor,
  WRITTEN,
  ENGINES,
  PAIRS,
  IMPOSSIBLE,
  ACCIDENTS,
  RULES,
  TRY,
  WHICH,
  CHAPTER,
} from '../content/door.js';
import { parseRule, resolve } from '../engine/index.js';
import { byId } from '../content/experiments.js';
import { incident } from '../content/incidents.js';

const NAME = { nginx: 'NGINX', traefik: 'Traefik', same: 'The same' };

/** 1. Rules travel down, visitors travel across. */
function picture() {
  const S = { what: 'gateway', engine: 'nginx', wrote: 12, runs: 12, reader: true, proxy: true };
  let timer = 0;
  const plate = (cls) => {
    const b = h('b');
    const r = h('span.read');
    const n = h('span.note');
    return { el: h(`div.st.${cls}`, h('span.np', b, r), h('span.in', n)), b, r, n };
  };
  const doc = plate('p-doc');
  const mid = plate('p-mid');
  const eng = plate('p-eng');
  const who = plate('p-who');
  const pods = plate('p-pods');
  put(who.b, 'Visitors');
  who.el.classList.add('outside');
  put(pods.b, 'web');
  pods.el.lastChild.prepend(
    h(
      'div.lamps',
      Array.from({ length: 6 }, () => h('i', { 'data-s': 'ok' })),
    ),
  );
  const svg = h('svg', { class: 'wires', 'aria-hidden': 'true' });
  const down = h('span.way.w-down', h('b', 'Rules go down'), 'the control plane');
  const across = h('span.way.w-across', h('b', 'Visitors go across'), 'the data plane');
  const pic = h('div.flow', svg, down, across, doc.el, mid.el, who.el, eng.el, pods.el);
  const say = h('p.flowsay', { role: 'status' });
  const change = h(
    'button.btn',
    {
      type: 'button',
      onclick: () => {
        S.wrote++;
        travel();
      },
    },
    'Change a rule',
  );
  const stop = h('button.btn.line', {
    type: 'button',
    onclick: () => {
      S.reader = !S.reader;
      if (S.reader) travel();
      draw();
    },
  });
  const crash = h('button.btn.line', {
    type: 'button',
    onclick: () => {
      S.proxy = !S.proxy;
      if (S.proxy && S.reader) S.runs = S.wrote;
      draw();
    },
  });
  const pick = (k) => (v) => {
    S[k] = v;
    S.reader = S.proxy = true;
    S.runs = S.wrote;
    clearTimeout(timer);
    draw();
  };
  const a = seg(
    'What you write',
    Object.entries(WRITTEN).map(([k, v]) => [k, v.name]),
    S.what,
    pick('what'),
  );
  const b = seg(
    'What does the work',
    Object.entries(ENGINES).map(([k, v]) => [k, v.name]),
    S.engine,
    pick('engine'),
  );

  const pair = () => PAIRS[`${S.what}+${S.engine}`];
  const stopped = () => !S.reader && pair()?.[1];
  function travel() {
    draw();
    if (!pair() || stopped() || !S.proxy) return;
    const n = S.wrote;
    pulse();
    clearTimeout(timer);
    timer = setTimeout(
      () => {
        S.runs = n;
        draw();
      },
      calm() ? 0 : 900,
    );
  }
  function pulse() {
    if (calm()) return;
    const paths = [...svg.querySelectorAll('.rule')];
    const L = paths.map((p) => p.getTotalLength());
    const all = L.reduce((x, y) => x + y, 0);
    const dot = h('circle', { r: 7, class: 'pulse' });
    svg.append(dot);
    const t0 = performance.now();
    const step = (t) => {
      let d = ((t - t0) / 850) * all;
      if (d >= all || !dot.isConnected) {
        dot.remove();
        return;
      }
      let i = 0;
      while (d > L[i]) {
        d -= L[i];
        i++;
      }
      const p = paths[i].getPointAtLength(d);
      attr(dot, 'cx', p.x);
      attr(dot, 'cy', p.y);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function wires() {
    const r = pic.getBoundingClientRect();
    if (!r.width) return;
    const at = (p, x, y) => {
      const q = p.el.getBoundingClientRect();
      return [q.left - r.left + q.width * x, q.top - r.top + q.height * y];
    };
    const P = pair();
    const works = P && S.proxy;
    const path = (p, q, cls) => h('path', { class: cls, d: `M${p.join(' ')}L${q.join(' ')}` });
    const lone = P && !P[0];
    fill(
      svg,
      [
        [at(who, 1, 0.5), at(eng, 0, 0.5), P ? 1 : 0],
        [at(eng, 1, 0.5), at(pods, 0, 0.5), works ? 1 : 0],
      ].map(([p, q, on]) => [
        path(p, q, 'pipe-e'),
        path(p, q, on ? 'pipe-i' : 'pipe-i dry'),
        on ? path(p, q, works ? 'pipe-d' : 'pipe-d bad') : null,
      ]),
      lone
        ? path(at(doc, 0.5, 1), at(eng, 0.5, 0), 'rule')
        : [
            path(at(doc, 0.5, 1), at(mid, 0.5, 0), P ? 'rule' : 'rule cut'),
            path(at(mid, 0.5, 1), at(eng, 0.5, 0), !P || stopped() ? 'rule cut' : 'rule'),
          ],
    );
  }
  function draw() {
    const P = pair();
    const W = WRITTEN[S.what];
    const kube = ['gateway', 'ingress'].includes(S.what);
    const behind = S.wrote !== S.runs;
    put(doc.b, W.name);
    put(doc.r, `version ${S.wrote}`);
    put(doc.n, `${W.sub}: “www goes to web”`);
    mid.el.hidden = !!P && !P[0];
    put(mid.b, P ? P[0] || '' : 'Nobody');
    put(mid.r, '');
    put(
      mid.n,
      !P
        ? 'no such translator'
        : stopped()
          ? 'stopped'
          : P[1]
            ? 'reads the rules, writes the proxy’s own configuration'
            : 'reads the rules from inside the proxy',
    );
    attr(mid.el, 'data-bad', !P || stopped() ? 'bad' : null);
    put(eng.b, ENGINES[S.engine].name);
    put(eng.r, !P || !S.proxy ? '' : `runs ${S.runs}`);
    put(
      eng.n,
      !P ? 'has no rules' : !S.proxy ? 'crashed' : behind ? 'still on the old rules' : 'handles every request',
    );
    attr(eng.el, 'data-bad', !P || !S.proxy ? 'bad' : behind ? 'warn' : null);
    put(who.r, '');
    put(who.n, !P ? 'nowhere to go' : S.proxy ? 'all served' : 'nobody gets in');
    attr(who.el, 'data-bad', !P || !S.proxy ? 'bad' : null);
    put(pods.r, '');
    put(pods.n, works() ? 'get their requests' : 'healthy, and idle');
    put(stop, stopped() ? 'Start the controller' : 'Stop the controller');
    stop.disabled = !P?.[1] || !S.proxy;
    put(crash, S.proxy ? 'Crash the proxy' : 'Start the proxy');
    crash.disabled = change.disabled = !P;
    if (P && !S.proxy) change.disabled = false;
    fill(
      say,
      md(
        !P
          ? IMPOSSIBLE(S.what, S.engine)
          : !S.proxy
            ? 'The proxy is the only thing here that a visitor ever touches, so this one hurts at once. Run at least two, on different machines.'
            : stopped()
              ? behind
                ? `You wrote version ${S.wrote}. The proxy still runs ${S.runs}, and no visitor notices. **Rules stop moving, visitors do not.** It gets dangerous slowly: new pods are not on its list, and old ones are.`
                : 'The controller is gone, and every visitor is still served. Now change a rule.'
              : P[2],
      ),
    );
    if (!P?.[1] && kube && P) stop.title = 'It is part of the proxy';
    else stop.title = '';
    wires();
  }
  const works = () => pair() && S.proxy;
  const ro = new ResizeObserver(wires);
  ro.observe(pic);
  const el = h(
    'div.doorpic',
    h(
      'div',
      h('div.two', h('div', h('h3', 'You write'), a), h('div', h('h3', 'The work is done by'), b)),
      say,
      h('div.row', change, stop, crash),
    ),
    pic,
  );
  draw();
  return {
    el,
    destroy() {
      ro.disconnect();
      clearTimeout(timer);
    },
  };
}

/** 2. One intention, two dialects side by side. */
function dialects() {
  const on = new Set(['split']);
  let left = 'gateway';
  let right = 'nginx';
  let last = 'split';
  const L = h('div.dia');
  const R = h('div.dia');
  const all = Object.entries(DIALECTS).map(([k, v]) => [k, v.name]);
  const pane = (el, k) => {
    const d = DIALECTS[k];
    const r = d.render(specFor([...on], k === 'traefik' ? 'traefik' : 'nginx'));
    const notes = Object.entries(r.notes).filter(([n]) => on.has(n));
    const box = el.children[1] || h('div');
    fill(
      box,
      h('p.small', h('strong', `${d.kind[0].toUpperCase()}${d.kind.slice(1)}. `), d.line),
      h(
        'pre.code',
        { tabindex: '0', 'aria-label': `${d.name}, ${r.lines.length} lines` },
        r.lines.map(([t, z]) => h('span', { 'data-on': z && on.has(z) ? (z === last ? '2' : '1') : null }, `${t}\n`)),
      ),
      notes.length
        ? h(
            'ul.dnotes',
            notes.map(([n, t]) => h('li', { 'data-on': n === last ? '1' : null }, md(t))),
          )
        : null,
    );
    if (!el.children[1]) el.append(box);
    const pre = box.querySelector('pre');
    const hit = pre.querySelector('[data-on="2"]');
    if (hit) pre.scrollTop = Math.max(0, hit.offsetTop - 60);
  };
  const draw = () => {
    pane(L, left);
    pane(R, right);
    [...chips.children].forEach((c) => attr(c, 'aria-pressed', on.has(c.dataset.k)));
  };
  const chips = h(
    'div.wants',
    { role: 'group', 'aria-label': 'What you want' },
    Object.entries(INTENTS).map(([k, v]) =>
      h(
        'button',
        {
          type: 'button',
          'data-k': k,
          onclick: () => {
            if (on.has(k)) {
              on.delete(k);
              last = [...on].at(-1);
            } else {
              on.add(k);
              last = k;
            }
            draw();
          },
        },
        h('i'),
        v.say,
      ),
    ),
  );
  L.append(
    seg('First dialect', all, left, (v) => {
      left = v;
      draw();
    }),
  );
  R.append(
    seg('Second dialect', all, right, (v) => {
      right = v;
      draw();
    }),
  );
  draw();
  return h(
    'div',
    chips,
    h('div.dias', L, R),
    h(
      'p.small.soft',
      'Every combination you can make here was given to the real NGINX, the real Traefik and a real Kubernetes API, and accepted.',
    ),
  );
}

/** 3. The same accident behind each of them. Guess before the bars appear. */
function accidents() {
  let k = 0;
  const guess = {};
  const tabs = h('div.accs', { role: 'tablist', 'aria-label': 'Accidents' });
  const body = h('div.acc');
  const draw = () => {
    const a = ACCIDENTS[k];
    const g = guess[a.id];
    fill(
      tabs,
      ACCIDENTS.map((x, i) =>
        h(
          'button',
          {
            type: 'button',
            role: 'tab',
            'aria-selected': String(i === k),
            'data-r': guess[x.id] ? (guess[x.id] === x.better ? '1' : '0') : null,
            onclick: () => {
              k = i;
              draw();
            },
          },
          String(i + 1),
        ),
      ),
    );
    const pct = (v) => `${v > 0 && v < 0.05 ? (v * 100).toFixed(1) : Math.round(v * 100)}%`;
    const state = { down: 'crash', reset: 'crash', silent: 'dead', slow: 'start', fast: 'ill' }[a.id];
    fill(
      body,
      h(
        'div',
        h(
          'div.four',
          { 'aria-hidden': 'true' },
          [0, 1, 2, 3].map((i) => h('i', { 'data-s': i === 1 ? state : 'ok' })),
        ),
        h('p.ask', a.say),
        g
          ? [
              h(
                'h3',
                { tabindex: '-1' },
                g === a.better
                  ? 'Yes.'
                  : `${a.better === 'same' ? 'There is no difference' : NAME[a.better]}. You said ${g === 'same' ? 'the same' : NAME[g]}.`,
              ),
              h('p', md(a.why)),
              h(
                'div.row',
                k < ACCIDENTS.length - 1
                  ? h(
                      'button.btn',
                      {
                        type: 'button',
                        onclick: () => {
                          k++;
                          draw();
                        },
                      },
                      'Next accident',
                      icon('next'),
                    )
                  : null,
                h('a', { href: `#${a.learn}` }, `Run it yourself: ${byId(a.learn).title}`),
              ),
            ]
          : [
              h('p', 'Behind which of the two do your visitors fare better?'),
              h(
                'div.row',
                ['nginx', 'traefik', 'same'].map((v) =>
                  h(
                    'button.btn.line',
                    {
                      type: 'button',
                      onclick: () => {
                        guess[a.id] = v;
                        draw();
                        body.querySelector('h3').focus({ preventScroll: true });
                      },
                    },
                    NAME[v],
                  ),
                ),
              ),
            ],
      ),
      h(
        'div.meas',
        h('p.small.soft', `Share of requests where ${a.of}`),
        h(
          'table.bars',
          h(
            'tbody',
            a.rows
              .slice(0, g ? 9 : 2)
              .map(([n, v]) =>
                h(
                  'tr',
                  h('th', { scope: 'row' }, n),
                  h(
                    'td',
                    h(
                      'div.bt',
                      g ? h('i', { 'data-z': v < 0.005 ? '1' : null, style: { width: `${v * 100}%` } }) : null,
                    ),
                    h('b', g ? pct(v) : '?'),
                  ),
                ),
              ),
          ),
        ),
        h(
          'p.small.soft',
          g
            ? 'Real programs, default settings unless the name says otherwise.'
            : 'Measured, and hidden until you have guessed.',
        ),
      ),
    );
  };
  draw();
  return h('div', tabs, body);
}

/** 4. Which rule gets the request, and why not the others? */
function tester() {
  const off = new Set();
  let old = false;
  const list = h('ol.rules');
  const verdict = h('p.won', { role: 'status' });
  const path = h('input', {
    id: 't-path',
    type: 'text',
    value: '/events/7',
    spellcheck: false,
    autocapitalize: 'off',
    autocomplete: 'off',
    oninput: () => draw(),
  });
  const meth = h(
    'select',
    { id: 't-m', onchange: () => draw() },
    ['GET', 'POST'].map((m) => h('option', m)),
  );
  const head = h('input', { id: 't-h', type: 'checkbox', onchange: () => draw() });
  const loose = h('input', {
    id: 't-o',
    type: 'checkbox',
    onchange: (e) => {
      old = e.target.checked;
      draw();
    },
  });
  const boxes = Object.entries(RULES).map(([k, t]) => {
    const why = h('span.why2');
    const c = h('input', {
      type: 'checkbox',
      checked: true,
      onchange: (e) => {
        if (e.target.checked) off.delete(k);
        else off.add(k);
        draw();
      },
    });
    return {
      k,
      t,
      why,
      li: h('li', h('label', c, h('code', t.replace(' -> ', '  →  ').replace(/^([^→]+)$/, '$1  →  web'))), why),
    };
  });
  add(
    list,
    boxes.map((b) => b.li),
  );
  function draw() {
    const q = {
      path: path.value.startsWith('/') ? path.value : `/${path.value}`,
      method: meth.value,
      headers: head.checked ? { 'x-tester': 'yes' } : {},
    };
    const rules = boxes.filter((b) => !off.has(b.k)).map((b) => parseRule(b.k, b.t));
    const r = resolve(rules, q, old);
    for (const b of boxes) {
      const x = r.trace.find((y) => y.name === b.k);
      attr(b.li, 'data-s', !x ? 'off' : x.won ? 'won' : x.no?.startsWith('matches') ? 'near' : 'no');
      put(b.why, !x ? 'switched off' : x.won ? 'gets it' : x.no);
    }
    fill(
      verdict,
      r.win
        ? [
            h('b', `${q.method} ${q.path}`),
            ' goes to ',
            h('b', r.win.to),
            r.why === 'the only rule that matches' ? ', the only rule that fits.' : `: ${r.why}.`,
          ]
        : [h('b', `${q.method} ${q.path}`), ' gets a ', h('b', '404'), ' from the gateway. No pod hears of it.'],
    );
    attr(verdict, 'data-bad', r.win ? null : '1');
  }
  const chips = h(
    'div.tries',
    TRY.map(([p, m = 'GET', t = false]) =>
      h(
        'button',
        {
          type: 'button',
          onclick: () => {
            path.value = p;
            meth.value = m;
            head.checked = t;
            draw();
          },
        },
        `${m === 'POST' ? 'POST ' : ''}${p}${t ? ' as a tester' : ''}`,
      ),
    ),
  );
  draw();
  return h(
    'div.tester',
    h(
      'div',
      h(
        'div.reqline',
        h('label', { for: 't-m' }, h('span', 'Method'), meth),
        h('label.grow', { for: 't-path' }, h('span', 'Path'), path),
      ),
      h('label.ck', { for: 't-h' }, head, h('span', 'Send the header ', h('code', 'x-tester: yes'))),
      chips,
      verdict,
      h(
        'label.ck',
        { for: 't-o' },
        loose,
        h('span', 'Read the rules the way ingress-nginx did, with ', h('code', 'use-regex')),
      ),
    ),
    h(
      'div',
      h('p.small.soft', 'The order in which they are written does not matter. Switch rules off to see who is next.'),
      list,
    ),
  );
}

export function doorPage() {
  const pic = picture();
  const link = (id) => {
    const e = byId(id);
    return h('li', h('a', { href: `#${id}` }, icon(e.predict.type), h('span', h('b', e.title))));
  };
  const inc = ['half-migrated', 'every-ship', 'five-are-fine'].map(incident);
  const el = h(
    'article.door',
    h(
      'section.wall.wrap',
      h(
        'div.doorhead',
        h('h1', 'The front door'),
        h(
          'p.ask',
          md(
            'NGINX and Traefik are programs that handle requests. Gateway API is a way of writing down what you want from such a program. They are compared as if you had to choose one of three. They answer **two different questions**.',
          ),
        ),
      ),
      pic.el,
    ),
    h(
      'section.wrap.band',
      h('h2', 'Say it once, read it four ways'),
      h('p.lead', 'Pick what you want. The lines that do it light up in both languages.'),
      dialects(),
    ),
    h(
      'section.desk.wrap.band',
      h('h2', 'Break something behind each of them'),
      h(
        'p.lead',
        'On a good day nobody can tell the two apart. We did the same five things to four small servers behind the real NGINX 1.30 and the real Traefik 3.8.',
      ),
      accidents(),
    ),
    h(
      'section.wrap.band',
      h('h2', 'Who gets this request?'),
      h(
        'p.lead',
        'Several rules can fit one request. In Gateway API the most specific one wins: exact path, then the longest prefix, then a named method, then the most headers.',
      ),
      tester(),
    ),
    h(
      'section.wrap.band.whichs',
      h('h2', 'Which one do you need?'),
      h(
        'dl.which',
        WHICH.map(([a, b]) => h('div', h('dt', a), h('dd', md(b)))),
      ),
    ),
    h(
      'section.desk.wrap.band',
      h('h2', 'Now with traffic'),
      h('p.lead', 'The same proxies stand in front of the simulated shop. Say what will happen, then run it.'),
      h(
        'div.doorend',
        h('ul.exl', CHAPTER.map(link)),
        h(
          'div',
          h('h3', 'On call at the front door'),
          h(
            'ul.exl',
            inc.map((i) => h('li', h('a', { href: `#incident-${i.id}` }, icon('pager'), h('span', h('b', i.title))))),
          ),
        ),
      ),
    ),
  );
  return {
    el,
    title: 'The front door',
    destroy() {
      pic.destroy();
    },
  };
}
