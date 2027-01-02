// Runs an experiment and gives its text and its tests something to read.

import { start, tick, run, slice } from '../engine/index.js';
import { defaults } from './experiments.js';

const reader = (w) => ({ w, at: (k, t) => slice(w, k, t, t + 1)[0], span: (k, a, b) => slice(w, k, a, b) });

/** Like run(), but calls `each` for every second from the start, which is how the board gets its film. */
function film(scn, secs, each) {
  const w = start(scn);
  while (w.t < secs) {
    tick(w, scn);
    each(w);
  }
  return w;
}

/** Run one experiment with its default knobs (or `k`), plus its comparisons. */
export function perform(e, k = {}, withVersus = true, each = null) {
  const base = defaults(e);
  const scn = e.scn({ ...base, ...k });
  const r = reader(each ? film(scn, e.secs, each) : run(scn, [], e.secs));
  r.vs = withVersus
    ? (e.versus || []).map((v) =>
        Object.keys(v.k).length ? reader(run(e.scn({ ...base, ...v.k }), [], e.secs)) : reader(r.w),
      )
    : [];
  return r;
}
export const truthOf = (e, r) =>
  e.predict.type === 'choice' ? e.predict.answer : e.predict.type === 'number' ? e.predict.truth(r) : null;

/** Was a predicted number close enough to say that you knew? */
export const close = (e, v, truth) =>
  e.predict.log ? Math.abs(Math.log(v / truth)) < 0.35 : Math.abs(v - truth) / truth < 0.1;
export const tidy = (e, v) => (e.predict.whole ? Math.round(v) : v >= 10 ? Math.round(v) : Number(v.toFixed(1)));
/** The smallest and the largest number that `close` accepts, as somebody could give them. */
export function accepted(e, truth) {
  const [lo, hi] = e.predict.log ? [truth * Math.exp(-0.35), truth * Math.exp(0.35)] : [truth * 0.9, truth * 1.1];
  const step = e.predict.whole || lo >= 10 ? 1 : 0.1;
  const round = (f, x) => Number((f(x / step) * step).toFixed(1));
  return [Math.max(e.predict.min, round(Math.ceil, lo)), Math.min(e.predict.max, round(Math.floor, hi))];
}

const LEVEL = 0.12; // how far off a curve may be on average, as a share of the paper's height
const SHAPED = 0.2; // and how far if it goes up and down where the real one does
export const CURVE_RULE = `A curve counts when it is off by less than ${LEVEL * 100}% of the paper’s height on average, or by less than ${SHAPED * 100}% when it has the right shape.`;

/**
 * How close was the pencil to the ink? Judges the level and the shape separately.
 * @param max @param min the top and the bottom of the paper it was drawn on. Whatever else is
 *   shown on it later does not make a bad curve better.
 */
export function judge(guess, truth, max, min = 0) {
  const n = Math.min(guess.length, truth.length);
  const span = max - min;
  const real = truth.slice(0, n).map((v) => Math.max(min, Math.min(max, v)));
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / n;
  const err = mean(real.map((y, i) => Math.abs(guess[i] - y))) / span;
  const [ma, mb] = [mean(guess.slice(0, n)), mean(real)];
  let sab = 0;
  let sa = 0;
  let sb = 0;
  for (let i = 0; i < n; i++) {
    const a = guess[i] - ma;
    const b = real[i] - mb;
    sab += a * b;
    sa += a * a;
    sb += b * b;
  }
  const level = (s) => Math.sqrt(s / n) / span < 0.05; // does it hardly move?
  const steady = Math.max(...real) - Math.min(...real) < 0.12 * span;
  // Between a line that moves and one that does not, there is no shape to compare.
  const shape = steady || level(sa) ? (steady && level(sa) ? 1 : 0) : sab / Math.sqrt(sa * sb);
  const alike = !steady && shape > 0.8;
  return {
    err,
    shape,
    right: err < LEVEL || (err < SHAPED && alike),
    word:
      err < 0.07
        ? 'Very close'
        : err < LEVEL
          ? 'Close'
          : alike
            ? err < SHAPED
              ? 'The right shape, and nearly the right size'
              : 'The right shape, the wrong size'
            : err < SHAPED
              ? 'Roughly the right level, a different shape'
              : steady && shape
                ? 'It does stay level, but somewhere else'
                : 'Not what happened',
  };
}
/** The curve somebody drew for an experiment, marked on the paper they drew it on. */
export const judged = (e, r, guess) =>
  judge(guess, r.span(e.predict.key, e.predict.known, e.secs), e.predict.max, e.chart.min ?? 0);
