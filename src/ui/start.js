// Start here: each tool in plain words, with something to press.

import { h, fill, md, icon, attr, calm } from './dom.js';
import { answers } from './widgets.js';
import { STEPS } from '../content/start.js';
import { byId } from '../content/experiments.js';

function toy(S) {
  let s = { ...S.state };
  let timer = 0;
  const pic = h('div.toy');
  const say = h('p.toysay', { role: 'status' });
  const row = h(
    'div.row',
    S.acts.map(([, now, later], i) =>
      h(`button.btn${i ? '.line' : ''}`, {
        type: 'button',
        onclick: () => {
          clearTimeout(timer);
          s = { ...s, ...now(s) };
          draw();
          if (later)
            timer = setTimeout(
              () => {
                s = { ...s, ...later(s) };
                draw();
              },
              calm() ? 900 : 1500,
            );
        },
      }),
    ),
  );
  const draw = () => {
    const v = S.show(s);
    fill(
      pic,
      v.boxes.map((b) =>
        h(
          `div.st${b.out ? '.outside' : ''}`,
          { 'data-bad': b.bad ? 'bad' : b.warn ? 'warn' : null },
          h('span.np', h('b', b.name), b.read ? h('span.read', b.read) : null),
          h(
            'span.in',
            b.chips?.length
              ? h(
                  'span.toychips',
                  b.chips.map((c) => h('span', { 'data-s': c.s }, h('i'), c.t)),
                )
              : null,
            b.note ? h('span.note', b.note) : null,
          ),
        ),
      ),
    );
    fill(say, md(v.say));
    S.acts.forEach(([label], i) => fill(row.children[i], typeof label === 'function' ? label(s) : label));
  };
  draw();
  return { el: h('div', pic, say, row), destroy: () => clearTimeout(timer) };
}

export function startPage(id) {
  const n = Math.max(
    0,
    STEPS.findIndex((x) => x.id === id),
  );
  const S = STEPS[n];
  const t = toy(S);
  const why = h('p', { role: 'status' });
  const quiz = answers(`start-${S.id}`, S.quiz.of, (i) => {
    quiz.reveal(S.quiz.a);
    fill(why, i === S.quiz.a ? 'Yes.' : 'Not quite. Look at the picture once more, then go on.');
  });
  const go = (x, label, ...k) => h(label, { href: `#start-${x.id}` }, ...k);
  const strip = h(
    'nav.steps',
    { 'aria-label': 'Steps' },
    STEPS.map((x, i) => {
      const a = go(x, 'a', `${i + 1}. ${x.name}`);
      if (i === n) attr(a, 'aria-current', 'step');
      return a;
    }),
  );
  const el = h(
    'article',
    h(
      'section.wall.wrap.startw',
      n === 0 && !id
        ? h('p.ask', 'New to all of this? Ten short steps, about three minutes each. No experience needed.')
        : null,
      strip,
      h('div.startg', h('div', h('h1', S.title), h('p.ask', S.problem), h('p', md(S.is))), t.el),
    ),
    h(
      'section.wrap.band.startb',
      h(
        'div',
        h('h2', 'Words you will hear'),
        h(
          'dl.wordl',
          S.words.map(([a, b]) => h('div', h('dt', a), h('dd', b))),
        ),
        S.real ? [h('h3', S.real[0]), h('pre.code', { tabindex: '0' }, S.real[1])] : null,
      ),
      h(
        'div',
        h('h2', 'Did it stick?'),
        h('p', S.quiz.q),
        quiz,
        why,
        h(
          'p.small',
          'When you have finished the ten steps, this comes back in ',
          h('a', { href: `#${S.next}` }, byId(S.next).title),
          '.',
        ),
        S.more
          ? h('p.small', 'Read more: ', h('a', { href: S.more[1], target: '_blank', rel: 'noopener' }, S.more[0]))
          : null,
        h(
          'div.row',
          n ? go(STEPS[n - 1], 'a.btn.line', icon('back'), 'Back') : null,
          STEPS[n + 1]
            ? go(STEPS[n + 1], 'a.btn', `Next: ${STEPS[n + 1].name}`, icon('next'))
            : h('a.btn', { href: '#slowest-one-percent' }, 'Your first experiment', icon('next')),
        ),
      ),
    ),
  );
  setTimeout(() => {
    const on = strip.querySelector('[aria-current]');
    strip.scrollLeft = on.offsetLeft - strip.offsetLeft - 40;
  });
  return { el, title: S.title, destroy: t.destroy };
}
