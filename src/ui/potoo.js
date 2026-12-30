// The bird. A potoo hunts at night with enormous eyes, and has slits in its
// eyelids so that it can watch while it sleeps. Its eyes follow the pager.

import { h } from './dom.js';

export function potoo(size = 40, mood = 'calm') {
  const eye = (x) =>
    h(
      'g',
      { class: 'eye' },
      h('circle', { cx: x, cy: 25, r: 12.4, fill: '#2a211a' }),
      h('circle', { cx: x, cy: 25, r: 10.8, class: 'iris', fill: '#f4c430' }),
      h('circle', { cx: x, cy: 25, r: 5.6, class: 'pupil', fill: '#17110c' }),
      h('circle', { cx: x + 2.4, cy: 21.6, r: 1.7, fill: '#fff' }),
      // The lid, with the two notches a real potoo has.
      h('path', {
        class: 'lid',
        fill: '#8a7662',
        stroke: '#2a211a',
        'stroke-width': 1.4,
        d: `M${x - 12.4} 25a12.4 12.4 0 0 1 24.8 0v1.6q-2.4 3-5.4 2.4l-2-3.4-2.6 4.4q-2.4.6-4.8 0l-2.6-4.4-2 3.4q-3 .6-5.4-2.4z`,
      }),
    );
  return h(
    'svg',
    { class: 'potoo', viewBox: '0 0 64 64', width: size, height: size, 'data-mood': mood, 'aria-hidden': 'true' },
    h('path', { fill: '#6d5b4a', d: 'M10 64c-3-14-5-26-3-38C9 13 20 5 32 5s23 8 25 21c2 12 0 24-3 38z' }),
    h('path', { fill: '#574738', d: 'M16 64c-1-9-1-14 0-19l4 6 3-8 4 9 5-9 5 9 4-9 3 8 4-6c1 5 1 10 0 19z' }),
    h('path', { stroke: '#8a7662', 'stroke-width': 1.6, fill: 'none', d: 'M22 12q10-6 20 0M26 16q6-3 12 0' }),
    h('path', {
      stroke: '#2a211a',
      'stroke-width': 2.2,
      fill: 'none',
      'stroke-linecap': 'round',
      d: 'M13 39q19 9 38 0',
    }),
    h('path', { fill: '#2a211a', d: 'M29.6 33.5h4.8L32 39z' }),
    eye(19),
    eye(45),
  );
}
