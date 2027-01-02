// The mimic panel: the whole production system on one wall. Stations are
// ordinary buttons in a grid; the pipes between them are drawn on a canvas
// that follows wherever the grid puts things.

import { h, put, attr, calm, css } from './dom.js';
import { ms, age } from '../../shell/format.js';

const pc = (x) => `${Math.round(x * 100)}%`;
const n0 = (x) => Math.round(x).toLocaleString('en');

/** name, what the plate says, does it belong to somebody else */
const STATIONS = [
  ['users', 'Visitors', true],
  ['edge', 'Edge'],
  ['lb', 'Load balancer'],
  ['gw', 'Gateway'],
  ['web', 'web'],
  ['catalog', 'catalog'],
  ['redis', 'Redis'],
  ['db', 'Database'],
  ['checkout', 'checkout'],
  ['pay', 'Payments', true],
  ['queue', 'Queue'],
  ['worker', 'worker'],
];
const APPS = ['web', 'catalog', 'checkout', 'worker'];

// Where each pipe leaves and enters: side, and a shift along that side in px.
const WIDE = {
  'users>edge': ['R', 0, 'L', 0],
  'edge>lb': ['R', 0, 'L', 0],
  'lb>web': ['R', 0, 'L', 0],
  'web>catalog': ['R', -16, 'L', 0],
  'web>checkout': ['R', 16, 'L', 0],
  'catalog>redis': ['R', -14, 'L', -14],
  'catalog>db': ['R', 18, 'L', -16],
  'checkout>db': ['R', -16, 'L', 16],
  'checkout>queue': ['R', 18, 'L', 18],
  'queue>worker': ['R', 0, 'L', 0],
  'checkout>pay': ['B', 0, 'T', 0],
  'worker>db': ['T', 0, 'R', 0],
};
const TALL = {
  'users>edge': ['R', 0, 'L', 0],
  'edge>lb': ['R', 0, 'L', 0],
  'lb>web': ['B', 14, 'R', -16],
  'web>catalog': ['L', 0, 'T', 0],
  'web>checkout': ['R', 16, 'T', -14],
  'catalog>redis': ['B', -18, 'T', -18],
  'catalog>db': ['B', 20, 'T', -16],
  'checkout>db': ['B', -20, 'T', 16],
  'checkout>queue': ['B', 18, 'T', 18],
  'queue>worker': ['B', 0, 'T', 0],
  'checkout>pay': ['L', 0, 'R', 0],
  'worker>db': ['L', 0, 'B', 0],
};
// With a gateway in the cluster, visitors take one more turn on the way to web.
const GATE = {
  wide: { 'lb>gw': ['R', 0, 'L', 0], 'gw>web': ['R', 0, 'L', 0] },
  tall: { 'lb>gw': ['B', 0, 'T', 0], 'gw>web': ['L', 0, 'R', 0], 'web>checkout': ['B', 18, 'T', -14] },
};
const routes = (tall, gate) => {
  const r = { ...(tall ? TALL : WIDE), ...(gate ? GATE[tall ? 'tall' : 'wide'] : {}) };
  if (gate) delete r['lb>web'];
  return r;
};
const ENGINE = { nginx: 'NGINX', traefik: 'Traefik' };

const meter = (cls = '') => h(`div.meter${cls}`, h('i'));
const setMeter = (m, v) => m.firstChild.style.setProperty('left', `${Math.max(0, Math.min(1, v || 0)) * 100}%`);

export class Board {
  /** @param o.head     a node for the empty corner of the wall
   *  @param o.onpick   called with a station's name
   *  @param o.focus    stations to keep bright; the rest step back
   *  @param o.controls a node for the space under the traffic line
   *  @param o.bird     a node for the top right corner
   *  @param o.machines @param o.change  show those bands
   *  @param o.reveal   mark pods that are ill although Kubernetes calls them ready
   */
  constructor(o = {}) {
    this.o = o;
    this.el = {};
    this.dots = [];
    this.f = null;
    this.last = 0;
    this.canvas = h('canvas', { 'aria-hidden': 'true' });
    this.plant = h('div.plant');
    if (o.head) this.plant.append(h('div.head', o.head));
    if (o.controls) this.plant.append(h('div.ctl', o.controls));
    if (o.bird) this.plant.append(h('div.perch', o.bird));
    for (const [k, name, outside] of STATIONS) {
      const read = h('span.read');
      const lamps = h('div.lamps');
      const m = meter();
      const note = h('span.note');
      const deal = k === 'gw' ? h('div.deal', { 'aria-hidden': 'true' }) : null;
      const el = h(
        `button.st.s-${k}`,
        {
          type: 'button',
          'data-k': k,
          class: outside ? 'outside' : null,
          onclick: () => o.onpick?.(k),
          onmouseenter: () => this.hot(k),
          onmouseleave: () => this.hot(null),
          onfocus: () => this.hot(k),
          onblur: () => this.hot(null),
        },
        h('span.np', h('b', name), read),
        h(
          'span.in',
          APPS.includes(k) ? lamps : null,
          deal,
          ['web', 'catalog', 'checkout', 'redis', 'db'].includes(k) ? m : null,
          note,
        ),
      );
      if (o.focus && !o.focus.includes(k)) el.classList.add('away');
      if (!o.onpick) el.tabIndex = -1;
      this.el[k] = { el, read, lamps, m, note, deal };
      if (k === 'gw') el.hidden = true;
      this.plant.append(el);
    }
    this.gauges = this.makeGauges();
    if (o.gauges !== false) this.plant.append(this.gauges.el);
    this.bays = h('div.bays', { role: 'group', 'aria-label': 'Machines and the pods on them' });
    this.change = h('div.change');
    this.root = h(
      'div.board',
      this.canvas,
      this.plant,
      o.machines === false ? null : this.bays,
      o.change === false ? null : this.change,
    );
    // A first guess, so that a phone does not see the wide board for a moment.
    this.root.classList.toggle('tall', typeof innerWidth === 'number' && innerWidth < 960);
    // A station grows when its words need another line, and the pipes have to follow.
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(this.root);
    for (const k in this.el) if (this.el[k].el) this.ro.observe(this.el[k].el);
    this.theme = new MutationObserver(() => this.colours());
    this.theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });
    this.mq = matchMedia('(prefers-color-scheme: dark)');
    this.onmq = () => this.colours();
    this.mq.addEventListener('change', this.onmq);
    this.spin = this.spin.bind(this);
    this.raf = requestAnimationFrame(this.spin);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.theme.disconnect();
    this.mq.removeEventListener('change', this.onmq);
  }
  hot(k) {
    attr(this.root, 'data-hot', APPS.includes(k) ? k : null);
  }

  makeGauges() {
    const tick = (v, big) => {
      const a = Math.PI * (1 - v);
      const r = big ? 66 : 70;
      return h('line', {
        x1: 100 + 78 * Math.cos(a),
        y1: 92 - 78 * Math.sin(a),
        x2: 100 + r * Math.cos(a),
        y2: 92 - r * Math.sin(a),
        'stroke-width': big ? 2.4 : 1.2,
      });
    };
    const needle = h(
      'g',
      { class: 'needle' },
      h('path', { d: 'M98.6 92L100 24l1.4 68z' }),
      h('circle', { cx: 100, cy: 92, r: 6 }),
    );
    const dial = h(
      'svg',
      { viewBox: '10 6 180 104', class: 'dialface', 'aria-hidden': 'true' },
      h('path', { class: 'zone', d: 'M26.7 65.3A78 78 0 0 1 174.2 67.9', fill: 'none' }),
      h(
        'g',
        { class: 'ticks' },
        Array.from({ length: 21 }, (_, i) => tick(i / 20, i % 5 === 0)),
      ),
      ...[0, 25, 50, 75, 100].map((v) => {
        const a = Math.PI * (1 - Math.max(6, Math.min(94, v)) / 100);
        return h('text', { x: 100 + 55 * Math.cos(a), y: 95 - 55 * Math.sin(a), 'text-anchor': 'middle' }, String(v));
      }),
      needle,
    );
    const good = h('b.num');
    const p99 = h('b.num');
    const left = h('b.num');
    return {
      needle,
      good,
      p99,
      left,
      el: h(
        'div.gauges',
        { role: 'group', 'aria-label': 'What visitors experience' },
        h('div.g.face', dial, h('div.gl', good, h('span', 'good requests'))),
        h('div.g', p99, h('span', 'the slowest 1% wait')),
        h('div.g', left, h('span', 'of the error budget left')),
      ),
    };
  }

  colours() {
    const c = css;
    this.c = {
      pipe: c('--pipe'),
      bad: c('--bad'),
      again: c('--again'),
      dry: c('--dry'),
      edge: c('--edge'),
      dot: c('--dot'),
    };
  }

  layout() {
    const r = this.root.getBoundingClientRect();
    if (!r.width) return;
    const p = this.plant.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.tall = p.width < 900;
    this.root.classList.toggle('tall', this.tall);
    this.w = r.width;
    this.hh = p.bottom - r.top + 8;
    Object.assign(this.canvas, { width: this.w * dpr, height: this.hh * dpr });
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${this.hh}px`;
    this.g = this.canvas.getContext('2d');
    this.g.scale(dpr, dpr);
    this.colours();
    const box = {};
    for (const k in this.el) {
      if (k === 'gw' && !this.gate) continue;
      const b = this.el[k].el.getBoundingClientRect();
      box[k] = { l: b.left - r.left, t: b.top - r.top, w: b.width, h: b.height };
    }
    const at = (k, side, d) => {
      const b = box[k];
      const cx = b.l + b.w / 2;
      const cy = b.t + b.h / 2;
      return { L: [b.l, cy + d], R: [b.l + b.w, cy + d], T: [cx + d, b.t], B: [cx + d, b.t + b.h] }[side];
    };
    this.path = {};
    for (const [k, [s1, d1, s2, d2]] of Object.entries(routes(this.tall, this.gate))) {
      const [a, b] = k.split('>');
      const p1 = at(a, s1, d1);
      const p2 = at(b, s2, d2);
      const H = (s) => s === 'L' || s === 'R';
      let pts;
      if (Math.abs(p1[0] - p2[0]) < 3 || Math.abs(p1[1] - p2[1]) < 3)
        pts = [p1, H(s1) ? [p2[0], p1[1]] : [p1[0], p2[1]]];
      else if (H(s1) && H(s2)) {
        const x = (p1[0] + p2[0]) / 2 + (k === 'catalog>db' || k === 'checkout>db' ? 4 : 0);
        pts = [p1, [x, p1[1]], [x, p2[1]], p2];
      } else if (!H(s1) && !H(s2)) {
        const y = (p1[1] + p2[1]) / 2;
        pts = [p1, [p1[0], y], [p2[0], y], p2];
      } else pts = H(s1) ? [p1, [p2[0], p1[1]], p2] : [p1, [p1[0], p2[1]], p2];
      const seg = [];
      let len = 0;
      for (let i = 1; i < pts.length; i++) {
        const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        seg.push([len, L, pts[i - 1], pts[i]]);
        len += L;
      }
      this.path[k] = { pts, seg, len };
    }
    this.dots = this.dots.filter((d) => this.path[d.k]);
    this.paint(0);
  }

  stroke(p, width, colour) {
    const g = this.g;
    const { pts } = p;
    g.beginPath();
    g.moveTo(...pts[0]);
    for (let i = 1; i < pts.length - 1; i++) g.arcTo(...pts[i], ...pts[i + 1], 13);
    g.lineTo(...pts.at(-1));
    g.lineWidth = width;
    g.strokeStyle = colour;
    g.stroke();
  }
  at(p, d) {
    for (const [a, L, u, v] of p.seg)
      if (d <= a + L) {
        const k = (d - a) / L;
        return [u[0] + (v[0] - u[0]) * k, u[1] + (v[1] - u[1]) * k];
      }
    return p.pts.at(-1);
  }

  /** Pipe width follows the number of requests, so a retry storm is visible as a swollen pipe. */
  paint(dt) {
    const { g, f, c } = this;
    if (!g || !this.path || !f) return;
    g.clearRect(0, 0, this.w, this.hh);
    g.lineJoin = 'round';
    g.lineCap = 'butt';
    for (const k in this.path) {
      const p = this.path[k];
      const [v, bad, again] = f.pipe[k] || [0, 0, 0];
      const w = v < 0.2 ? 3 : Math.max(3.5, Math.min(this.tall ? 20 : 26, Math.sqrt(v) * 0.68));
      this.stroke(p, w + 3, c.edge);
      this.stroke(p, w, v < 0.2 ? c.dry : c.pipe);
      if (v >= 0.2) {
        if (again > 0.03) this.stroke(p, Math.max(1.5, w * Math.min(1, again + bad * (1 - again))), c.again);
        if (bad > 0.004) this.stroke(p, Math.max(1.5, w * bad), c.bad);
      }
      if (dt && v >= 0.2 && !this.still) {
        p.due = (p.due || 0) + dt * Math.min(9, 1 + v / 38);
        while (p.due > 1) {
          p.due--;
          if (this.dots.length < 340)
            this.dots.push({ k, d: 0, bad: Math.random() < bad, back: false, r: this.tall ? 1.7 : 2.1 });
        }
      }
    }
    const speed = this.tall ? 90 : 120;
    for (const d of this.dots) {
      const p = this.path[d.k];
      d.d += (d.back ? -0.8 : 1) * speed * dt;
      if (d.d >= p.len) {
        if (d.bad && !d.back) d.back = true;
        else d.gone = true;
      }
      if (d.back && d.d < p.len - Math.min(46, p.len * 0.6)) d.gone = true;
      const [x, y] = this.at(p, Math.max(0, Math.min(p.len, d.d)));
      g.beginPath();
      g.arc(x, y, d.back ? d.r + 1.2 : d.r, 0, 7);
      g.fillStyle = d.back ? c.bad : c.dot;
      g.fill();
      if (d.back) {
        g.lineWidth = 1;
        g.strokeStyle = c.dot;
        g.stroke();
      }
    }
    this.dots = this.dots.filter((d) => !d.gone);
  }
  spin(now) {
    this.raf = requestAnimationFrame(this.spin);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (document.hidden || calm() || !this.root.isConnected) return;
    const r = this.root.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    this.paint(dt);
  }

  update(f) {
    this.f = f;
    const E = this.el;
    const reveal = this.o.reveal;
    if (!!f.gw !== !!this.gate) {
      this.gate = !!f.gw;
      E.gw.el.hidden = !this.gate;
      this.root.classList.toggle('has-gw', this.gate);
      this.layout();
    }
    const state = (k, fail) => attr(E[k].el, 'data-bad', fail > 0.25 ? 'bad' : fail > 0.02 ? 'warn' : null);
    put(E.users.read, `${n0(f.rps)}/s`);
    put(E.users.note, f.good > 0.995 ? 'all served' : `${pc(f.browse)} can look, ${pc(f.buy)} can buy`);
    state('users', 1 - f.good);
    // During an incident the board does not say it for you: somebody has to look at the certificate.
    const cert = this.o.unseen?.() ? 90 : f.edge.cert;
    put(E.edge.read, f.edge.shed ? `-${Math.round(f.edge.shed)}%` : '');
    put(
      E.edge.note,
      cert <= 0
        ? 'certificate expired'
        : f.edge.shed
          ? 'turning visitors away'
          : f.edge.stale > 0.01
            ? `${pc(f.edge.stale)} at old address`
            : cert < 14
              ? `certificate: ${cert < 1 ? `${Math.max(1, Math.round(cert * 24))} h` : `${Math.round(cert)} d`} left`
              : 'DNS, TLS, CDN',
    );
    state('edge', cert <= 0 ? 1 : f.edge.stale);
    put(E.lb.read, '');
    put(
      E.lb.note,
      f.gw ? '2 gateway pods' : f.lb.dead > 0.001 ? `${pc(f.lb.dead)} sent to dead pods` : `${f.lb.n} healthy targets`,
    );
    state('lb', f.gw ? 0 : f.lb.dead);
    if (f.gw) this.door(f.gw, E.gw, state);
    for (const a of APPS) {
      const s = f.app[a];
      const e = E[a];
      put(e.read, a === 'worker' ? `${n0(s.rate)}/s` : ms(s.p99));
      if (a !== 'worker') attr(e.read.parentElement, 'data-of', 'slowest 1%');
      lamps(e.lamps, s.pods, reveal);
      if (a !== 'worker') {
        setMeter(e.m, s.busy);
        put(e.note, s.q > 2 ? `${n0(s.q)} waiting in line` : `${pc(s.busy)} of workers busy`);
      } else put(e.note, 'sends the emails');
      state(a, s.fail);
      attr(
        e.el,
        'aria-label',
        `${a}: ${s.pods.filter((x) => x === 'ok' || x === 'ill').length} of ${s.want} pods ready, ${pc(s.fail)} failing${a === 'worker' ? '' : `, slowest 1% ${ms(s.p99)}`}`,
      );
    }
    put(E.redis.read, f.redis.up ? pc(f.redis.hit) : 'down');
    setMeter(E.redis.m, f.redis.hit);
    put(E.redis.note, 'answered from cache');
    state('redis', f.redis.up ? (f.redis.hit < 0.5 ? 0.3 : f.redis.hit < 0.75 ? 0.05 : 0) : 1);
    const D = f.db;
    put(E.db.read, !D.open || !D.up ? '' : `${pc(D.cpu)} CPU`);
    setMeter(E.db.m, D.cpu);
    put(
      E.db.note,
      !D.open
        ? 'cannot be reached'
        : !D.up
          ? 'restarting'
          : D.lock
            ? 'waiting for a lock'
            : D.q > 2
              ? `${n0(D.q)} queries in line`
              : D.want > D.max && !D.pool
                ? 'refusing connections'
                : `${n0(D.conns)} of ${D.pool ? 60 : D.max} connections`,
    );
    state('db', D.open && D.up ? D.fail : 1);
    put(E.pay.read, f.pay.down ? 'down' : ms(f.pay.ms));
    put(
      E.pay.note,
      f.pay.down
        ? 'not answering'
        : f.pay.over
          ? '429, too many requests'
          : f.pay.ms > 1000
            ? 'very slow'
            : 'another company',
    );
    state('pay', f.pay.down || f.pay.over ? 1 : f.pay.ms > 1000 ? 0.3 : 0);
    put(E.queue.read, n0(f.queue.depth));
    put(E.queue.note, f.queue.age > 5 ? `oldest: ${age(f.queue.age)}` : 'emails to send');
    state('queue', f.queue.age > 300 ? 0.5 : f.queue.age > 60 ? 0.1 : 0);
    const G = this.gauges;
    put(G.good, f.good > 0.9995 ? '100%' : `${(f.good * 100).toFixed(1)}%`);
    G.needle.style.transform = `rotate(${(f.good - 0.5) * 180}deg)`;
    put(G.p99, ms(f.p99));
    put(G.left, `${(f.left * 100).toFixed(1)}%`);
    attr(G.el, 'data-bad', f.good < 0.9 ? 'bad' : f.good < 0.99 ? 'warn' : null);
    if (this.bays.isConnected) this.machines(f);
    if (this.change.isConnected) this.plane(f);
    if (calm()) this.paint(0);
  }

  /** One bar for each pod, as tall as its share of the visitors. */
  door(g, e, state) {
    put(e.read, ENGINE[g.engine]);
    state('gw', g.lost);
    const why = {
      404: 'no rule for it',
      500: g.byPod > 0.001 ? 'a pod said so' : 'points at nothing',
      502: 'pod did not answer properly',
      503: 'no pod to ask',
      504: 'pod took too long',
      none: 'waiting for a silent pod',
    }[g.code];
    put(
      e.note,
      g.code
        ? `${pc(g.lost)} ${g.code === 'none' ? 'get nothing' : `get a ${g.code}`}: ${why}`
        : g.saved > 0.001
          ? `${pc(g.saved)} asked a second pod`
          : { turn: 'in turn', least: 'fewest in progress', two: 'less busy of two' }[g.lb],
    );
    const d = e.deal;
    const top = Math.max(0.3, ...g.deal.map((x) => x[0]));
    d.hidden = !this.o.reveal;
    if (!this.o.reveal) return;
    while (d.children.length > g.deal.length) d.lastChild.remove();
    while (d.children.length < g.deal.length) d.append(h('i'));
    g.deal.forEach(([v, s], i) => {
      const b = d.children[i];
      b.style.setProperty('height', `${Math.max(6, (100 * v) / top)}%`);
      attr(b, 'data-s', s);
    });
  }

  machines(f) {
    const B = this.bays;
    const pend = Object.entries(f.pend);
    const n = f.nodes.length + (pend.length ? 1 : 0);
    while (B.children.length > n) B.lastChild.remove();
    while (B.children.length < n)
      B.append(
        h(
          'div.bay',
          { role: 'group' },
          h('div.bh', h('b'), h('span')),
          h('div.pods'),
          h('div.bm', h('span', 'CPU'), meter('.s'), h('span', 'disk'), meter('.s')),
        ),
      );
    f.nodes.forEach((x, i) => {
      const el = B.children[i];
      const [a, b] = el.firstChild.children;
      attr(el, 'data-s', x.dead ? 'dead' : x.sick ? 'sick' : !x.up ? 'new' : null);
      put(a, `Zone ${x.az}`);
      put(
        b,
        x.gone
          ? 'NotReady'
          : x.dead
            ? 'no power'
            : x.sick
              ? 'disk full, emptied'
              : !x.up
                ? 'starting'
                : x.off
                  ? 'cordoned'
                  : x.name.replace('ip-', '').replaceAll('-', '.'),
      );
      pods(el.children[1], x.pods, this.o.reveal);
      setMeter(el.lastChild.children[1], x.dead ? 0 : x.cpu);
      setMeter(el.lastChild.children[3], x.disk / 100);
      attr(
        el,
        'aria-label',
        `Zone ${x.az}, ${b.textContent}: ${x.pods.length} pods, CPU ${pc(x.dead ? 0 : x.cpu)}, disk ${Math.round(x.disk)}%`,
      );
    });
    if (pend.length) {
      const el = B.lastChild;
      const [a, b] = el.firstChild.children;
      attr(el, 'data-s', 'none');
      put(a, 'Nowhere');
      put(b, 'no room for these');
      pods(
        el.children[1],
        pend.flatMap(([app, k]) => Array(k).fill([app, 'pend'])),
      );
    }
  }

  plane(f) {
    if (!this.change.children.length)
      for (const [k, t] of [
        ['git', 'Git'],
        ['argo', 'Argo CD'],
        ['terraform', 'Terraform'],
      ])
        this.change.append(
          h('button.cp', { type: 'button', 'data-k': k, onclick: () => this.o.onpick?.(k) }, h('b', t), h('span')),
        );
    const [g, a, t] = this.change.children;
    const say = (el, s, st) => {
      put(el.lastChild, s);
      attr(el, 'data-s', st);
    };
    say(g, `${f.git.by}: ${f.git.msg}`, f.git.ahead ? 'off' : null);
    const off = f.argo.filter((x) => x[1] === 'off').map((x) => x[0]);
    const dif = f.argo.filter((x) => x[1] === 'differs').map((x) => x[0]);
    const ab = f.argo.find((x) => x[1] === 'aborted');
    const can = f.argo.find((x) => x[2]);
    say(
      a,
      ab
        ? `${ab[0]}: canary stopped`
        : can
          ? `${can[0]}: trying one pod first`
          : off.length
            ? `paused for ${off.join(', ')}`
            : dif.length
              ? `${dif.join(', ')}: cluster differs from git`
              : 'cluster matches git',
      ab || dif.length ? 'warn' : off.length ? 'off' : null,
    );
    say(
      t,
      f.busy
        ? 'applying…'
        : f.tf
          ? `${f.tf} setting${f.tf > 1 ? 's' : ''} differ${f.tf > 1 ? '' : 's'} from the files`
          : 'AWS matches the files',
      f.tf ? 'warn' : null,
    );
  }
}

const seen = (s, reveal) => (s === 'ill' && !reveal ? 'ok' : s);
function lamps(el, states, reveal) {
  attr(el, 'data-n', states.length > 14 ? 'l' : states.length > 7 ? 'm' : null);
  while (el.children.length > states.length) el.lastChild.remove();
  while (el.children.length < states.length) el.append(h('i'));
  states.forEach((s, i) => attr(el.children[i], 'data-s', seen(s, reveal)));
}
function pods(el, list, reveal) {
  while (el.children.length > list.length) el.lastChild.remove();
  while (el.children.length < list.length) el.append(h('i.pod'));
  list.forEach(([a, st], i) => {
    const s = seen(st, reveal);
    const p = el.children[i];
    attr(p, 'data-a', a);
    attr(p, 'data-s', s);
    put(p, a.slice(0, 2));
    attr(
      p,
      'title',
      `${a} pod: ${{ ok: 'ready', start: 'starting', crash: 'restarting after a crash', pull: 'waiting for an image that does not exist', pend: 'waiting for a machine', lie: 'gets traffic but cannot answer', ill: 'ready, says Kubernetes, but something is wrong with it', dead: 'gone with its machine' }[s]}`,
    );
  });
}

/** The alarm windows every control room has: one engraved window per rule. */
export const WINDOWS = [
  ['ErrorBudgetBurn', 'Budget burning'],
  ['HighLatencyP99', 'Slow pages'],
  ['CheckoutErrors', 'Checkout errors'],
  ['DatabaseCPUHigh', 'Database CPU'],
  ['DatabaseConnectionsHigh', 'Connections'],
  ['QueueOldestMessageAge', 'Emails late'],
  ['KubePodCrashLooping', 'Crash loop'],
  ['KubePodPending', 'Pods pending'],
  ['KubeNodeNotReady', 'Machine lost'],
  ['NodeDiskFilling', 'Disk filling'],
  ['CertificateExpiresSoon', 'Certificate'],
];
export function annunciator() {
  const w = Object.fromEntries(WINDOWS.map(([k, t]) => [k, h('span', { 'data-w': k }, t)]));
  // The windows are for the eyes. A screen reader hears one sentence, and only when it changes.
  const said = h('p.sr-only', { role: 'status' });
  const wins = h('div.wins', { 'aria-hidden': 'true' }, Object.values(w), h('em', 'No alarms'));
  const el = h('div.alarms', said, wins);
  return {
    el,
    update(f) {
      const on = WINDOWS.filter(([k]) => f.alerts.includes(k));
      for (const [k] of WINDOWS)
        attr(w[k], 'data-on', f.alerts.includes(k) ? (k === 'ErrorBudgetBurn' ? 'page' : 'ticket') : null);
      attr(wins, 'data-n', on.length);
      put(
        said,
        on.length
          ? `Alarms on: ${on.map(([k, t]) => `${t}${k === 'ErrorBudgetBurn' ? ', which pages you' : ''}`).join('; ')}.`
          : 'No alarms.',
      );
    },
  };
}
