// A small picture of a system: boxes, the lines between them, and what is
// moving along a line right now. On a narrow screen the rows become columns.
//
// picture({ at: { you: [0, 0], shop: [1, 0] }, wires: ['you>shop'], groups: [{ name: 'AWS', of: ['shop'] }] })
//   .update({ boxes: [{ id: 'you', name: 'You', note: 'waiting' }], go: [['you>shop', 'GET /']] })

import { h, fill, attr, calm } from './dom.js';

const chip = (c) => h('span', { 'data-s': c.s || null }, h('i'), c.t);
const line = (v) =>
  v.map((y, i) => `${i ? 'L' : 'M'}${(i / (v.length - 1)) * 100} ${40 - Math.min(1, y) * 38}`).join('');
/** A small curve. `at` puts a dot on it, from 0 to 1. */
function spark(o) {
  const v = Array.isArray(o) ? o : o.v;
  const dot = Array.isArray(o) ? undefined : o.at;
  const y = dot === undefined ? 0 : v[Math.round(dot * (v.length - 1))];
  return h(
    'span.spark',
    h('svg', { viewBox: '0 0 100 41', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, h('path', { d: line(v) })),
    dot === undefined
      ? null
      : h('i', { style: { left: `${dot * 100}%`, bottom: `${(Math.min(1, y) * 38 + 1) / 0.41}%` } }),
  );
}
/** Sorted bars, some of them with a name. */
const hist = ({ v, max, marks }) =>
  h(
    'span.hist',
    v.map((x, i) =>
      h(
        'i',
        { 'data-m': marks[i] ? '1' : null, style: { height: `${Math.max(2, (x / max) * 100)}%` } },
        marks[i] ? h('small', marks[i]) : null,
      ),
    ),
  );
function inside(b) {
  return [
    b.spark ? spark(b.spark) : null,
    b.hist ? hist(b.hist) : null,
    b.chips?.length ? h('span.toychips', b.chips.map(chip)) : null,
    b.stack
      ? h(
          'span.stack',
          b.stack.map(([t, s, r]) => h('span', { 'data-s': s || null }, h('b', t), r ? h('small', r) : null)),
        )
      : null,
    b.bars
      ? h(
          'span.tbars',
          b.bars.map(([t, from, to, s]) =>
            h(
              'span',
              h('small', t),
              h(
                'span',
                h('i', { 'data-s': s || null, style: { left: `${from * 100}%`, width: `${(to - from) * 100}%` } }),
              ),
            ),
          ),
        )
      : null,
    b.meter !== undefined
      ? h('span.fillbar', { 'data-s': b.meter >= 1 ? 'bad' : b.meter > 0.8 ? 'warn' : null }, [
          h('i', { style: { width: `${Math.min(1, b.meter) * 100}%` } }),
        ])
      : null,
    b.lines ? h('span.lines', b.lines.join('\n')) : null,
    b.note ? h('span.note', b.note) : null,
  ];
}
const paint = (el, b) => {
  attr(el, 'data-bad', b.bad ? 'bad' : b.warn ? 'warn' : null);
  el.setAttribute(
    'class',
    ['st', b.out && 'outside', b.paper && 'sheet', b.hot && 'hot', b.dim && 'dim', b.press && 'press']
      .filter(Boolean)
      .join(' '),
  );
  fill(el, h('span.np', h('b', b.name), b.read ? h('span.read', b.read) : null), h('span.in', inside(b)));
};

/** From the edge of one box to the edge of another, with at most one bend. */
export function route(a, b) {
  const gx = Math.max(b.l - a.r, a.l - b.r);
  const gy = Math.max(b.t - a.b, a.t - b.b);
  const across = gx >= 20 || gx >= gy; // sideways, unless one is right above the other
  const [s, e, S, E] = across ? ['l', 'r', 't', 'b'] : ['t', 'b', 'l', 'r'];
  const on = b[s] >= a[e];
  const p1 = on ? a[e] : a[s];
  const p2 = on ? b[s] : b[e];
  const lo = Math.max(a[S], b[S]);
  const hi = Math.min(a[E], b[E]);
  const same = hi - lo > 26;
  const q1 = same ? (lo + hi) / 2 : (a[S] + a[E]) / 2;
  const q2 = same ? q1 : (b[S] + b[E]) / 2;
  const m = (p1 + p2) / 2;
  const d = across
    ? same
      ? `M${p1} ${q1}H${p2}`
      : `M${p1} ${q1}H${m}V${q2}H${p2}`
    : same
      ? `M${q1} ${p1}V${p2}`
      : `M${q1} ${p1}V${m}H${q2}V${p2}`;
  const [x, y] = across ? [p2, q2] : [q2, p2];
  const k = on ? -9 : 9;
  const tip = across
    ? `${x},${y} ${x + k},${y - 6} ${x + k},${y + 6}`
    : `${x},${y} ${x - 6},${y + k} ${x + 6},${y + k}`;
  return {
    d,
    tip,
    mid: across ? [m, (q1 + q2) / 2] : [(q1 + q2) / 2, m],
    across,
    room: Math.abs(p2 - p1),
    top: Math.min(a.t, b.t),
  };
}

export function picture(o = {}) {
  const wires = o.wires || [];
  const flow = !o.at && !wires.length;
  const svg = h('svg.wires', { 'aria-hidden': 'true' });
  const tags = h('div.wtags');
  const grid = h('div.pgrid');
  const el = h(`div.pic${flow ? '.loose' : ''}`, svg, grid, tags);
  const have = new Map();
  const frames = (o.groups || []).map((g) => ({
    g,
    el: h('div.pgroup', { 'data-in': g.in || null }, h('span', g.name)),
  }));
  let tall = null;
  let last = { boxes: [] };
  const place = (b, i) => {
    const [c, r] = o.at?.[b.id] || [i, 0];
    return tall ? o.tall?.[b.id] || [r, c] : [c, r];
  };
  function lay() {
    const wide = el.clientWidth;
    if (!wide) return;
    if (!flow) {
      const cs = last.boxes.map((b, i) => (o.at?.[b.id] || [i, 0])[0]);
      const cols = Math.max(o.cols || 0, ...cs.map((c) => c + 1));
      const was = tall;
      tall = wide / cols < (o.min || 168);
      if (was !== tall) attr(el, 'data-tall', tall ? '1' : null);
      const at = last.boxes.map(place);
      const n = Math.max(...at.map((p) => p[0])) + 1;
      grid.style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`;
      last.boxes.forEach((b, i) => {
        have.get(b.id).style.gridArea = `${at[i][1] + 1} / ${at[i][0] + 1}`;
      });
      for (const f of frames) {
        const mine = last.boxes.map((b, i) => (f.g.of.includes(b.id) ? at[i] : null)).filter(Boolean);
        f.el.hidden = !mine.length;
        if (!mine.length) continue;
        const c = mine.map((p) => p[0]);
        const r = mine.map((p) => p[1]);
        f.el.style.gridArea = `${Math.min(...r) + 1} / ${Math.min(...c) + 1} / ${Math.max(...r) + 2} / ${Math.max(...c) + 2}`;
      }
    }
    const O = el.getBoundingClientRect();
    const box = (id) => {
      const n = have.get(id);
      if (!n) return null;
      const r = n.getBoundingClientRect();
      return { l: r.left - O.left, r: r.right - O.left, t: r.top - O.top, b: r.bottom - O.top };
    };
    attr(svg, 'width', O.width);
    attr(svg, 'height', O.height);
    const go = (last.go || []).map((g) => (Array.isArray(g) ? g : [g]));
    const kids = [];
    const labels = [];
    for (const w of o.bare && tall ? [] : wires) {
      const [a, b] = w.split('>').map(box);
      if (!a || !b) continue;
      kids.push(h('path', { d: route(a, b).d, class: 'wire' }));
    }
    go.forEach(([w, text, how], i) => {
      const [a, b] = w.split('>').map(box);
      if (!a || !b) return;
      const p = route(a, b);
      kids.push(h('path', { d: p.d, class: `wire on${how ? ` ${how}` : ''}` }));
      kids.push(h('polyline', { points: p.tip, class: `head${how ? ` ${how}` : ''}` }));
      if (!calm())
        for (let k = 0; k < 2; k++) {
          const m = document.createElementNS('http://www.w3.org/2000/svg', 'animateMotion');
          attr(m, 'dur', '1.7s');
          attr(m, 'repeatCount', 'indefinite');
          attr(m, 'begin', `${-k * 0.85}s`);
          attr(m, 'path', p.d);
          const dot = h('circle', { r: 4.5, class: `dot${how ? ` ${how}` : ''}` });
          dot.append(m);
          kids.push(dot);
        }
      // Where there is no room between two boxes, the label sits above the gap.
      const needs = Math.min(text ? text.length * 7.4 + 16 : 0, wide < 620 ? 1e3 : 104);
      const above = text && p.across && needs > p.room;
      if (text && !(o.quiet && tall))
        labels.push(
          h(
            'span',
            {
              'data-how': how || null,
              style: {
                left: `${p.mid[0]}px`,
                top: `${above ? p.top - 13 : p.mid[1]}px`,
                'max-width': `${Math.max(92, above ? 200 : p.across ? p.room - 14 : 170)}px`,
              },
            },
            go.length > 1 && last.count !== false ? `${i + 1}. ${text}` : text,
          ),
        );
    });
    fill(svg, kids);
    fill(tags, labels);
  }
  function update(v) {
    last = { ...v, boxes: v.boxes.map((b, i) => ({ id: `${b.name}/${i}`, ...b })) };
    const ids = new Set(last.boxes.map((b) => b.id));
    for (const [id, n] of have)
      if (!ids.has(id)) {
        n.remove();
        have.delete(id);
      }
    for (const f of frames) if (!f.el.parentNode) grid.prepend(f.el);
    for (const b of last.boxes) {
      let n = have.get(b.id);
      if (!n) {
        n = h(b.press ? 'button' : 'div', b.press ? { type: 'button', onclick: () => b.press() } : null);
        have.set(b.id, n);
      }
      grid.append(n);
      paint(n, b);
    }
    lay();
  }
  const ro = new ResizeObserver(lay);
  ro.observe(el);
  return { el, update, node: (id) => have.get(id), destroy: () => ro.disconnect() };
}
