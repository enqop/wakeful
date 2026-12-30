// The bird on the night shift. It is wide awake while everybody else sleeps, and
// has a lamp on its forehead that is lit while somebody is being paged.

import { h } from './dom.js';

const INK = '#1f1813';
export function bird(size = 40, mood = 'calm') {
  const eye = (x) =>
    h(
      'g',
      { class: 'eye' },
      h('circle', { cx: x, cy: 26, r: 12.6, fill: INK }),
      h('circle', { cx: x, cy: 26, r: 10.9, class: 'iris', fill: '#ffcb2e' }),
      h('circle', { cx: x, cy: 26, r: 6.2, class: 'pupil', fill: '#120d09' }),
      h('circle', { cx: x + 2.6, cy: 23, r: 2.3, class: 'glint', fill: '#fff' }),
      h('circle', { cx: x - 2.2, cy: 28.8, r: 1.1, class: 'glint', fill: '#fff' }),
      h('circle', { cx: x, cy: 26, r: 11.2, class: 'lid', fill: '#a58a6e' }), // only to blink with
    );
  return h(
    'svg',
    { class: 'bird', viewBox: '0 0 64 64', width: size, height: size, 'data-mood': mood, 'aria-hidden': 'true' },
    h('path', {
      stroke: '#f0a63a',
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
      fill: 'none',
      d: 'M22.5 58v3.4M26 58.6v3.2M38 58.6v3.2M41.5 58v3.4',
    }),
    h('path', {
      fill: '#8a6f56',
      d: 'M7 3.5q7 1.3 12 4.9 13-4.2 26 0 5-3.6 12-4.9 1.3 9 .2 17.5C62.5 42 54 60 32 60S1.5 42 6.8 21Q5.7 12.5 7 3.5z',
    }),
    h('path', {
      fill: '#6b5442',
      d: 'M5.6 27C1.5 42 8 55.5 20 58.6 13.5 51 11 42 11.5 34zM58.4 27C62.5 42 56 55.5 44 58.6 50.5 51 53 42 52.5 34z',
    }),
    h('path', { fill: '#cdb393', d: 'M32 37c9 0 14.5 4 14.5 10.5S40.5 58.5 32 58.5 17.5 54 17.5 47.5 23 37 32 37z' }),
    h('path', {
      stroke: '#8a6f56',
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      fill: 'none',
      d: 'M23.5 46.5l2.2 2.2 2.2-2.2M36.1 46.5l2.2 2.2 2.2-2.2M29.8 51.3l2.2 2.2 2.2-2.2',
    }),
    eye(19.2),
    eye(44.8),
    h('path', {
      fill: '#f0a63a',
      stroke: INK,
      'stroke-width': 1.4,
      'stroke-linejoin': 'round',
      d: 'M28.3 33.5q3.7-2.4 7.4 0L32 41z',
    }),
    // The head lamp and its strap.
    h('path', { stroke: INK, 'stroke-width': 3.6, fill: 'none', d: 'M10.5 13.5Q32 6.5 53.5 13.5' }),
    h('circle', { cx: 32, cy: 10, r: 5.6, fill: INK }),
    h('circle', { cx: 32, cy: 10, r: 3.7, class: 'lamp' }),
  );
}
