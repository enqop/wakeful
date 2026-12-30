// Recorder paper. Shows runs in ink, and lets you draw what you expect in
// pencil before the pen moves.

import { h, fill, put, attr } from './dom.js';
import { age, ms } from '../../shell/format.js';

export const say = {
  ms: (v) => ms(v),
  '%': (v) => `${(v * 100).toFixed((v > 0 && v < 0.1) || (v > 0.9 && v < 0.9995) ? 1 : 0)}%`,
  '%100': (v) => `${Math.round(v)}%`,
  MiB: (v) => `${Math.round(v)} MiB`,
  dur: (v) => age(v),
  s: (v) => `${v.toFixed(v < 10 ? 1 : 0)} s`,
  '': (v) => (v >= 100 || Number.isInteger(v) ? Math.round(v).toLocaleString('en') : v.toFixed(1)),
};
export const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const nice = (x) => {
  const p = 10 ** Math.floor(Math.log10(x));
  return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((k) => k * p).find((k) => k >= x * 0.999);
};
const steps = (max, min, unit) => {
  if (unit === '%') {
    const d = max - min > 0.6 ? 0.25 : max - min > 0.25 ? 0.1 : 0.05;
    return Array.from({ length: Math.floor((max - min) / d + 1.001) }, (_, i) => min + i * d);
  }
  const raw = (max - min) / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const d = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw * 0.99);
  return Array.from({ length: Math.floor((max - min) / d + 1.001) }, (_, i) => min + i * d);
};
const COLS = 90;
const top0 = (o) => o.max ?? o.draw?.max ?? null;

export class Chart {
  /** @param o { secs, unit, max?, min?, label, height?, marks?, series: [{name, data, ink}], draw?: {known, max, onchange}, onscrub?, small? } */
  constructor(o) {
    this.o = o;
    this.until = o.until ?? o.secs;
    this.series = o.series || [];
    this.guess = null;
    this.cursor = null;
    this.svg = h('svg', { role: 'img', 'aria-label': o.label || '' });
    this.tip = h('div.tip', { hidden: true });
    this.legend = h('div.legend');
    this.table = h('div.scroll.nums', { hidden: true });
    this.more = h('button.more', { type: 'button', onclick: () => this.toggleTable() }, 'Show as numbers');
    this.root = h(
      'figure.paper',
      { class: o.small ? 'small' : null },
      h('figcaption', h('span', o.label || ''), this.legend),
      h('div.plot', this.svg, this.tip),
      o.small || o.draw ? null : h('div.pfoot', this.more),
      this.table,
    );
    this.ro = new ResizeObserver(() => this.render());
    this.ro.observe(this.svg);
    this.svg.addEventListener('pointermove', (e) => {
      if (this.down) this.pen(e);
      else this.point(e);
    });
    this.svg.addEventListener('pointerleave', () => {
      if (!this.down) this.point(null);
    });
    this.svg.addEventListener('pointerdown', (e) => {
      if (!this.o.draw) {
        this.point(e);
        return;
      }
      e.preventDefault();
      this.svg.setPointerCapture(e.pointerId);
      this.down = true;
      this.lastCol = null;
      this.guess ??= Array(COLS + 1).fill(null);
      this.pen(e);
    });
    const up = () => {
      if (!this.down) return;
      this.down = false;
      this.settle();
    };
    this.svg.addEventListener('pointerup', up);
    this.svg.addEventListener('pointercancel', up);
  }
  destroy() {
    this.ro.disconnect();
  }

  set(series) {
    this.series = series;
    this.render();
    if (!this.table.hidden) this.numbers();
  }
  /** Move the pen: only the first `t` seconds are visible. */
  show(t) {
    this.until = t;
    this.render();
  }
  /** Put a time marker on the paper. */
  mark(t) {
    this.cursor = t;
    this.render();
  }

  scale() {
    const { o } = this;
    const all = this.series.flatMap((s) => s.data);
    let top = o.max ?? o.draw?.max ?? null;
    let hi = -Infinity;
    for (const v of all) if (v > hi) hi = v;
    if (top === null || hi > top * 1.001)
      top =
        o.unit === '%'
          ? Math.min(1.05, Math.max(top || 0.05, hi * 1.05))
          : nice(Math.max(hi * 1.06, o.unit === '%100' ? 100 : 1e-6, top || 0));
    this.y0 = o.min ?? 0;
    this.y1 = top;
    if (o.draw?.max && this.y1 < o.draw.max) this.y1 = o.draw.max;
  }

  /** What the paper shows, in one sentence, for those who cannot see it. */
  name(fmt) {
    const label = this.o.label || 'Chart';
    const parts = this.series.map((s) => {
      const v = s.data.slice(0, Math.max(1, Math.round(this.until ?? s.data.length))).filter(Number.isFinite);
      if (!v.length) return '';
      const lo = v.reduce((a, b) => Math.min(a, b));
      const hi = v.reduce((a, b) => Math.max(a, b));
      const who = this.series.length > 1 && s.name ? `${s.name}: ` : '';
      return `${who}${fmt(v.at(-1))} at the end, between ${fmt(lo)} and ${fmt(hi)}.`;
    });
    attr(this.svg, 'aria-label', [`${label}.`, ...parts].join(' ').trim());
  }

  render() {
    const W = this.svg.clientWidth;
    if (!W) return;
    const { o } = this;
    const H = this.svg.clientHeight || 260;
    this.scale();
    const fmt = say[o.unit] || say[''];
    this.name(fmt);
    const L = o.small ? 54 : 58;
    const R = 12;
    const T = 10;
    const B = 22;
    const w = W - L - R;
    const hh = H - T - B;
    const X = (this.X = (t) => L + (t / o.secs) * w);
    const Y = (this.Y = (v) =>
      T + hh - ((Math.max(this.y0, Math.min(this.y1, v)) - this.y0) / (this.y1 - this.y0)) * hh);
    Object.assign(this, { L, w, T, hh });
    const every = [5, 10, 15, 30, 60, 120, 300, 600].find((d) => (o.secs / d) * 52 < w) || 900;
    const kids = [];
    for (let t = 0; t <= o.secs; t += every) {
      kids.push(h('line', { class: 'gr', x1: X(t), x2: X(t), y1: T, y2: T + hh }));
      if (X(t) < W - 20)
        kids.push(h('text', { class: 'ax', x: X(t), y: H - 5, 'text-anchor': t ? 'middle' : 'start' }, mmss(t)));
    }
    const bare = top0(o) === null && !this.series.some((x) => x.data.length);
    for (const v of steps(this.y1, this.y0, o.unit)) {
      kids.push(
        h('line', { class: 'gr', x1: L, x2: L + w, y1: Y(v), y2: Y(v) }),
        h('text', { class: 'ax', x: L - 7, y: Y(v) + 4.5, 'text-anchor': 'end' }, bare ? '' : fmt(v)),
      );
    }
    for (const [v, t] of o.marks || [])
      kids.push(
        h('line', { class: 'mk', x1: L, x2: L + w, y1: Y(v), y2: Y(v) }),
        h('text', { class: 'mkt', x: L + 6, y: Y(v) - 5 }, t),
      );
    if (o.draw)
      kids.push(h('rect', { class: 'blank', x: X(o.draw.known), y: T, width: L + w - X(o.draw.known), height: hh }));
    const line = (d) => {
      const st = Math.max(1, Math.floor(d.length / (w * 1.2)));
      let p = '';
      const n = Math.min(d.length, Math.ceil(this.until));
      for (let i = 0; i < n; i += st) p += `${p ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(d[i]).toFixed(1)}`;
      if (n > 1) p += `L${X(n - 1).toFixed(1)} ${Y(d[n - 1]).toFixed(1)}`;
      return p;
    };
    for (const s of [...this.series].reverse())
      if (s.data.length) kids.push(h('path', { class: `ink i-${s.ink || 'k1'}`, d: line(s.data) }));
    if (this.guess) {
      let p = '';
      this.guess.forEach((v, i) => {
        if (v !== null) p += `${p ? 'L' : 'M'}${X(this.tOf(i)).toFixed(1)} ${Y(v).toFixed(1)}`;
      });
      if (p)
        kids.push(
          h('path', { class: 'pencil2', d: p, transform: 'translate(.8 1)' }),
          h('path', { class: 'pencil', d: p }),
        );
    }
    const m = this.series[0];
    if (m?.data.length && this.until < o.secs) {
      const i = Math.min(m.data.length - 1, Math.ceil(this.until) - 1);
      if (i >= 0) kids.push(h('circle', { class: 'nib', cx: X(i), cy: Y(m.data[i]), r: 5 }));
    }
    if (this.cursor !== null)
      kids.push(h('line', { class: 'cur', x1: X(this.cursor), x2: X(this.cursor), y1: T, y2: T + hh }));
    if (o.draw && !this.guess)
      kids.push(
        h(
          'text',
          { class: 'hint', x: (X(o.draw.known) + L + w) / 2, y: T + hh / 2, 'text-anchor': 'middle' },
          w < 420 ? 'Draw here' : 'Draw your curve here',
        ),
      );
    fill(this.svg, kids);
    const named = this.series.filter((s) => s.name);
    const pencil = this.guess && !o.draw;
    fill(
      this.legend,
      named.length > 1 || pencil
        ? [
            ...named.map((s) => h('span', h('i', { class: `sw i-${s.ink || 'k1'}` }), s.name)),
            pencil ? h('span', h('i.sw.pc'), 'your prediction') : null,
          ]
        : null,
    );
  }

  tOf(i) {
    const k = this.known ?? this.o.draw?.known ?? 0;
    return k + (i / COLS) * (this.o.secs - k);
  }
  at(e) {
    const r = this.svg.getBoundingClientRect();
    return [
      ((e.clientX - r.left - this.L) / this.w) * this.o.secs,
      this.y0 + ((this.T + this.hh - (e.clientY - r.top)) / this.hh) * (this.y1 - this.y0),
    ];
  }

  pen(e) {
    const { known } = this.o.draw;
    this.known = known;
    const [t, v0] = this.at(e);
    const v = Math.max(this.y0, Math.min(this.y1, v0));
    const c = Math.max(0, Math.min(COLS, Math.round(((t - known) / (this.o.secs - known)) * COLS)));
    if (this.lastCol === null) {
      const j = this.guess.findIndex((x) => x !== null);
      if (j < 0) {
        const s = this.series[0]?.data.at(-1) ?? v;
        for (let i = 0; i <= c; i++) this.guess[i] = s + ((v - s) * i) / Math.max(1, c);
      }
      this.guess[c] = v;
    } else {
      const [a, b] = [this.lastCol, c];
      const n = Math.abs(b - a) || 1;
      for (let i = 0; i <= n; i++) this.guess[a + Math.sign(b - a) * i] = this.lastV + ((v - this.lastV) * i) / n;
    }
    this.lastCol = c;
    this.lastV = v;
    this.render();
  }
  /** Fill what was not drawn: holes by joining them up, the end by carrying on level. */
  settle() {
    const g = this.guess;
    let last = null;
    for (let i = 0; i <= COLS; i++) {
      if (g[i] === null) continue;
      if (last !== null && i - last > 1)
        for (let k = last + 1; k < i; k++) g[k] = g[last] + ((g[i] - g[last]) * (k - last)) / (i - last);
      last = i;
    }
    for (let k = last + 1; k <= COLS; k++) g[k] = g[last];
    this.render();
    this.o.draw?.onchange?.(g);
  }
  /** For keyboards: a curve through a few points. */
  bend(vals) {
    this.known = this.o.draw.known;
    const s = this.series[0]?.data.at(-1) ?? vals[0];
    const p = [s, ...vals];
    this.guess = Array.from({ length: COLS + 1 }, (_, i) => {
      const x = (i / COLS) * vals.length;
      const k = Math.min(vals.length - 1, Math.floor(x));
      return p[k] + (p[k + 1] - p[k]) * (x - k);
    });
    this.render();
    this.o.draw.onchange?.(this.guess);
  }
  /** The prediction, one value for each second after `known`. */
  predicted() {
    const { known } = this;
    return Array.from({ length: this.o.secs - known }, (_, i) => {
      const x = (i / (this.o.secs - known)) * COLS;
      const k = Math.floor(x);
      return this.guess[k] + ((this.guess[k + 1] ?? this.guess[k]) - this.guess[k]) * (x - k);
    });
  }
  /** Stop drawing; keep the pencil line on the paper. */
  freeze() {
    this.o.draw = null;
    this.root.querySelector('.plot').after(h('div.pfoot', this.more));
    this.render();
  }

  point(e) {
    if (this.o.draw || !this.series.length) return;
    if (!e) {
      this.tip.hidden = true;
      this.svg.querySelector('.hair')?.remove();
      return;
    }
    const t = Math.round(Math.max(0, Math.min(Math.min(this.o.secs, this.until) - 1, this.at(e)[0])));
    const fmt = say[this.o.unit] || say[''];
    this.tipAt(t, fmt);
    this.o.onscrub?.(t);
  }
  tipAt(t, fmt) {
    this.svg.querySelector('.hair')?.remove();
    const x = this.X(t);
    this.svg.append(h('line', { class: 'hair', x1: x, x2: x, y1: this.T, y2: this.T + this.hh }));
    const rows = this.series
      .filter((s) => s.data[t] !== undefined)
      .map((s) =>
        h(
          'div',
          this.series.length > 1 ? h('i', { class: `sw i-${s.ink || 'k1'}` }) : null,
          h('b', fmt(s.data[t])),
          s.name ? ` ${s.name}` : '',
        ),
      );
    if (this.guess && t >= this.known)
      rows.push(
        h(
          'div',
          h('i.sw.pc'),
          h('b', fmt(this.predicted()[Math.min(t - this.known, this.o.secs - this.known - 1)])),
          ' predicted',
        ),
      );
    fill(this.tip, h('div.tt', mmss(t)), rows);
    this.tip.hidden = false;
    const half = this.tip.offsetWidth / 2;
    this.tip.style.left = `${Math.max(half + 2, Math.min(this.svg.clientWidth - half - 2, x))}px`;
  }
  toggleTable() {
    this.table.hidden = !this.table.hidden;
    put(this.more, this.table.hidden ? 'Show as numbers' : 'Hide the numbers');
    attr(this.more, 'aria-expanded', !this.table.hidden);
    if (!this.table.hidden) this.numbers();
  }
  numbers() {
    const fmt = say[this.o.unit] || say[''];
    const n = 12;
    const ts = Array.from({ length: n + 1 }, (_, i) => Math.min(this.o.secs - 1, Math.round((i / n) * this.o.secs)));
    fill(
      this.table,
      h(
        'table',
        h(
          'thead',
          h(
            'tr',
            h('th', 'Time'),
            this.series.map((s) => h('th', s.name || this.o.label)),
          ),
        ),
        h(
          'tbody',
          ts.map((t) =>
            h(
              'tr',
              h('th', mmss(t)),
              this.series.map((s) => h('td', s.data[t] === undefined ? '' : fmt(s.data[t]))),
            ),
          ),
        ),
      ),
    );
  }
}

/** How close was the pencil to the ink? Judges the level and the shape separately. */
export function judge(guess, truth, max, min = 0) {
  const n = Math.min(guess.length, truth.length);
  const span = max - min;
  let err = 0;
  let ma = 0;
  let mb = 0;
  let hi = -Infinity;
  let lo = Infinity;
  for (let i = 0; i < n; i++) {
    const y = Math.min(max, truth[i]);
    err += Math.abs(guess[i] - y);
    ma += guess[i];
    mb += y;
    hi = Math.max(hi, y);
    lo = Math.min(lo, y);
  }
  err /= n * span;
  ma /= n;
  mb /= n;
  let sab = 0;
  let sa = 0;
  let sb = 0;
  for (let i = 0; i < n; i++) {
    const a = guess[i] - ma;
    const b = Math.min(max, truth[i]) - mb;
    sab += a * b;
    sa += a * a;
    sb += b * b;
  }
  const flat = (hi - lo) / span < 0.12;
  const shape = flat ? (Math.sqrt(sa / n) / span < 0.08 ? 1 : 0) : sa < 1e-12 ? 0 : sab / Math.sqrt(sa * sb);
  return {
    err,
    shape,
    right: err < 0.12 || (err < 0.2 && shape > 0.8),
    word:
      err < 0.07
        ? 'Very close'
        : err < 0.12
          ? 'Close'
          : shape > 0.75
            ? 'The right shape, the wrong size'
            : err < 0.2
              ? 'Roughly the right level, a different shape'
              : 'Not what happened',
  };
}
