// Two kinds of picture you can touch. A toy has buttons and no end. A walk goes
// one step at a time, and somewhere on the way asks what happens next.

import { h, fill, md, icon, calm } from './dom.js';
import { answers, seg } from './widgets.js';
import { picture } from './picture.js';

let n = 0;

/** Buttons that change a state. `later` is what happens a moment after. */
export function actions(acts, get, set) {
  let timer = 0;
  const row = h(
    'div.row.acts',
    acts.map((a, i) => {
      if (a.slide) {
        const out = h('output');
        const id = `sl-${++n}`;
        const input = h('input', {
          type: 'range',
          id,
          min: a.min,
          max: a.max,
          step: a.step || 1,
          value: String(get()[a.slide]),
          oninput: (e) => set({ [a.slide]: +e.target.value }),
        });
        return h('div.slide', { 'data-i': i }, h('label', { for: id }, a.label), input, out);
      }
      const [, now, later] = a;
      return h(`button.btn${i ? '.line' : ''}`, {
        type: 'button',
        onclick: () => {
          clearTimeout(timer);
          set(now(get()));
          if (later) timer = setTimeout(() => set(later(get())), calm() ? 900 : 1500);
        },
      });
    }),
  );
  return {
    el: row,
    draw() {
      const s = get();
      acts.forEach((a, i) => {
        const el = row.children[i];
        if (a.slide) {
          fill(el.lastChild, a.say ? a.say(s[a.slide]) : String(s[a.slide]));
          el.children[1].value = String(s[a.slide]);
        } else fill(el, typeof a[0] === 'function' ? a[0](s) : a[0]);
      });
    },
    stop: () => clearTimeout(timer),
  };
}

export function toy(F) {
  let s = { ...F.state };
  const pic = picture(F);
  const say = h('p.toysay', { role: 'status' });
  const acts = actions(
    F.acts,
    () => s,
    (d) => {
      s = { ...s, ...d };
      draw();
    },
  );
  const draw = () => {
    const v = F.show(s);
    pic.update(v);
    fill(say, md(v.say));
    acts.draw();
  };
  draw();
  return {
    el: h('div.fig', pic.el, say, acts.el),
    destroy() {
      acts.stop();
      pic.destroy();
    },
  };
}

/** Everything the steps up to `k` have changed. */
export function at(F, k) {
  const boxes = Object.fromEntries(Object.entries(F.nodes).map(([id, b]) => [id, { id, ...b }]));
  for (const st of F.steps.slice(0, k + 1))
    for (const [id, p] of Object.entries(st.set || {})) boxes[id] = { ...(boxes[id] || { id, name: id }), ...p };
  const st = F.steps[k];
  for (const id of st.hot || []) boxes[id] = { ...boxes[id], hot: true };
  return { boxes: Object.values(boxes).filter((b) => !b.gone), go: st.go, say: st.say };
}

export function walk(F) {
  let k = 0;
  const passed = new Set();
  const pic = picture(F);
  const say = h('div.walksay', { role: 'status' });
  const count = h('span.soft');
  const back = h('button.btn.line', { type: 'button', onclick: () => to(k - 1) }, icon('back'), 'Back');
  const next = h('button.btn', { type: 'button', onclick: () => to(k === F.steps.length - 1 ? 0 : k + 1) });
  const name = `walk-${++n}`;
  function to(i) {
    k = Math.max(0, Math.min(F.steps.length - 1, i));
    const st = F.steps[k];
    pic.update(at(F, k));
    back.disabled = k === 0;
    const last = k === F.steps.length - 1;
    const wait = st.ask && !passed.has(k);
    next.disabled = !!wait;
    fill(next, last ? [icon('redo'), 'From the start'] : ['Next', icon('next')]);
    fill(count, `${k + 1} of ${F.steps.length}`);
    fill(say, h('p', md(st.say)));
    if (st.ask) {
      const why = h('p.why1', { hidden: true });
      const a = answers(`${name}-${k}`, st.ask.of, () => {
        a.reveal(st.ask.a, 'The better answer');
        passed.add(k);
        next.disabled = false;
        fill(why, md(st.ask.why));
        why.hidden = false;
      });
      say.append(h('p.ask1', h('strong', md(st.ask.q))), a, why);
      if (passed.has(k)) {
        a.reveal(st.ask.a, 'The better answer');
        fill(why, md(st.ask.why));
        why.hidden = false;
      }
    }
  }
  to(0);
  return {
    el: h('div.fig.walk', pic.el, h('div.walkbar', say, h('div.row', back, next, count))),
    destroy: pic.destroy,
  };
}
export const figure = (F) => (F.steps ? walk(F) : toy(F));
export { seg };
