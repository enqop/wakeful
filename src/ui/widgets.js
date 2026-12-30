import { h, attr } from './dom.js';

/** A row of positions to choose from. */
export function seg(label, items, value, onpick) {
  const el = h('div.seg', { role: 'group', 'aria-label': label });
  const set = (v) => {
    value = v;
    [...el.children].forEach((b, i) => attr(b, 'aria-pressed', items[i][0] === v));
  };
  for (const [v, t] of items)
    el.append(
      h(
        'button',
        {
          type: 'button',
          onclick: () => {
            set(v);
            onpick(v);
          },
        },
        t,
      ),
    );
  set(value);
  el.set = set;
  return el;
}

/** Answers as large buttons. `reveal` shows which one was right. */
export function answers(name, options, onpick) {
  let picked = null;
  const el = h('div.answers', { role: 'radiogroup', 'aria-label': name });
  options.forEach((o, i) =>
    el.append(
      h(
        'label.ans',
        h('input', {
          type: 'radio',
          name,
          value: String(i),
          onchange: () => {
            picked = i;
            onpick(i);
          },
        }),
        h('span', o),
      ),
    ),
  );
  el.reveal = (right, word = 'What happened') => {
    [...el.children].forEach((l, i) => {
      l.firstChild.disabled = true;
      attr(l, 'data-r', i === right ? 'right' : i === picked ? 'wrong' : 'other');
      if (i === right) l.append(h('em', i === picked ? 'Your answer, and right' : word));
      else if (i === picked) l.append(h('em', 'Your answer'));
    });
  };
  return el;
}

export const SURE = [
  [25, 'Guessing'],
  [50, 'Leaning'],
  [75, 'Fairly sure'],
  [95, 'Certain'],
];
