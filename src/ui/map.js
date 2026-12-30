// The map: every part, every line between them, and four ways to walk it.

import { h, fill, md, icon, attr } from './dom.js';
import { picture } from './picture.js';
import { seg } from './widgets.js';
import { PARTS, LINKS, WIRES, JOURNEYS, around, wire } from '../content/map.js';
import { lesson } from '../content/path.js';

const say = ([a, b, verb]) => {
  const x = `${PARTS[a].the || PARTS[a].name} ${verb} ${PARTS[b].the || PARTS[b].name}`;
  return x[0].toUpperCase() + x.slice(1);
};

/** The neighbours of some parts: what comes in on the left, what goes out on the right. */
export function corner(ids) {
  const links = around(ids).slice(0, 9);
  const me = ids.filter((id) => links.some((l) => l[0] === id || l[1] === id));
  const left = [...new Set(links.filter((l) => !me.includes(l[0])).map((l) => l[0]))];
  const right = [...new Set(links.filter((l) => !me.includes(l[1])).map((l) => l[1]))].filter((x) => !left.includes(x));
  const at = {};
  const rows = Math.max(left.length, right.length, me.length);
  const put = (xs, c) =>
    xs.forEach((id, i) => {
      at[id] = [c, Math.round(((i + 0.5) * rows) / xs.length - 0.5)];
    });
  put(left, 0);
  put(me, left.length ? 1 : 0);
  put(right, left.length ? 2 : 1);
  // On a phone: who comes first on top, then this lesson's part, then the rest.
  const tall = {};
  let row = 0;
  for (const xs of [left, me, right]) {
    xs.forEach((id, i) => {
      tall[id] = [i % 2, row + (i >> 1)];
    });
    row += Math.ceil(xs.length / 2);
  }
  const pic = picture({ at, tall, wires: links.map(wire), min: 150, quiet: true });
  const list = h('ul.links');
  const show = (i) => {
    const l = links[i];
    pic.update({
      boxes: Object.keys(at).map((id) => ({
        id,
        name: PARTS[id].name,
        out: PARTS[id].out,
        hot: !!l && (l[0] === id || l[1] === id),
        note: PARTS[id].lessons.length ? '' : undefined,
      })),
      go: l ? [[wire(l), l[2]]] : [],
    });
    [...list.children].forEach((x, j) => attr(x.firstChild, 'aria-pressed', j === i));
  };
  fill(
    list,
    links.map((l, i) => h('li', h('button', { type: 'button', onclick: () => show(i) }, say(l)), h('p', l[3]))),
  );
  show(0);
  return {
    el: h('div.corner', pic.el, h('div', list, h('p.small', h('a', { href: '#map' }, 'See the whole map')))),
    destroy: pic.destroy,
  };
}

export function mapPage() {
  let trip = null;
  let k = 0;
  let sel = null;
  const pic = picture({
    at: Object.fromEntries(Object.entries(PARTS).map(([id, p]) => [id, p.at])),
    tall: Object.fromEntries(Object.entries(PARTS).map(([id, p]) => [id, p.tall])),
    wires: WIRES,
    min: 150,
    bare: true, // on a phone, only the lines that matter right now
  });
  const card = h('div.mapcard', { role: 'status' });
  const draw = () => {
    const J = trip && JOURNEYS.find((j) => j.id === trip);
    const step = J?.steps[k];
    const on = new Set(J ? J.steps.slice(0, k + 1).flatMap(([w]) => w.split('>')) : []);
    const near = sel ? around([sel]) : [];
    if (sel) for (const l of near) on.add(l[0]).add(l[1]);
    pic.update({
      boxes: Object.entries(PARTS).map(([id, p]) => ({
        id,
        name: p.name,
        out: p.out,
        dim: on.size > 0 && !on.has(id),
        hot: id === sel || (step && step[0].split('>').includes(id)),
        press: () => {
          sel = sel === id ? null : id;
          trip = null;
          tabs.set(null);
          draw();
          if (sel) card.scrollIntoView({ block: 'nearest' });
        },
      })),
      go: sel ? near.map((l) => [wire(l), '']) : step ? [[step[0], '']] : [],
      count: false,
    });
    if (sel) {
      const p = PARTS[sel];
      fill(
        card,
        h('h2', p.name),
        h('p.ask', p.is),
        h(
          'ul',
          near.map((l) => h('li', h('strong', `${say(l)}. `), l[3])),
        ),
        h(
          'p',
          p.lessons.map((id, i) => [i ? ', ' : 'Lessons: ', h('a', { href: `#learn-${id}` }, lesson(id).name)]),
        ),
      );
    } else if (J) {
      const last = k === J.steps.length - 1;
      fill(
        card,
        h('h2', J.line),
        h('p.ask', md(step[1])),
        last ? h('p', md(J.end)) : null,
        h(
          'div.row',
          h(
            'button.btn.line',
            { type: 'button', disabled: k === 0, onclick: () => ((k -= 1), draw()) },
            icon('back'),
            'Back',
          ),
          h(
            'button.btn',
            { type: 'button', onclick: () => ((k = last ? 0 : k + 1), draw()) },
            last ? [icon('redo'), 'From the start'] : ['Next', icon('next')],
          ),
          h('span.soft', `${k + 1} of ${J.steps.length}`),
        ),
      );
    } else
      fill(
        card,
        h('h2', 'Press a part, or choose a way through'),
        h(
          'p',
          'Every line is something that one part does for another. When it breaks, that is where the trouble travels.',
        ),
      );
  };
  const tabs = seg(
    'A way through the map',
    JOURNEYS.map((j) => [j.id, j.name]),
    null,
    (v) => {
      trip = v;
      sel = null;
      k = 0;
      draw();
    },
  );
  draw();
  return {
    title: 'The map',
    el: h(
      'article',
      h(
        'section.wall.wrap.mapw',
        h('h1', 'How it all connects'),
        h(
          'p.ask',
          `${Object.keys(PARTS).length} parts, ${LINKS.length} lines. Nobody learns this by heart. Follow somebody through it instead.`,
        ),
        h('div.maptabs', tabs),
        h('div.mapg', card, h('div.bigmap', pic.el)),
        h('p.onmap', h('a', { href: '#request' }, 'Follow one real request, millisecond by millisecond')),
      ),
    ),
    destroy: pic.destroy,
  };
}
