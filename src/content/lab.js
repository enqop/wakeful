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
