// The card behind each station on the board.

import { h, fill, md } from './dom.js';
import { PARTS } from '../content/parts.js';

export function inspector({ run }) {
  const el = h('aside.card', { hidden: true, 'aria-live': 'polite' });
  return {
    el,
    open(k) {
      const p = PARTS[k];
      if (!p) return;
      if (!el.hidden && el.dataset.k === k) {
        el.hidden = true;
        return;
      }
      el.dataset.k = k;
      el.hidden = false;
      fill(
        el,
        h(
          'div.ch',
          h('h3', p.name),
          h(
            'button',
            {
              type: 'button',
              'aria-label': 'Close',
              onclick: () => {
                el.hidden = true;
              },
            },
            '×',
          ),
        ),
        h('p', md(p.is)),
        h('p', h('strong', 'Leans on. '), md(p.leans)),
        h('p', h('strong', 'How it fails')),
        h(
          'ul',
          p.fails.map((f) => h('li', md(f))),
        ),
        h(
          'div.looks',
          p.look.map((c) => h('button', { type: 'button', onclick: () => run(c) }, h('code', c))),
        ),
      );
      el.scrollIntoView({ block: 'nearest' });
    },
  };
}
