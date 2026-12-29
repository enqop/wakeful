// Running an incident: the clock, the shell, the record of what was done, and
// the honest look back afterwards.

import { start, tick, run, slice, avg, podsOf, nodeOf } from '../engine/index.js';
import { exec } from '../shell/index.js';

export const LIMIT = 1800; // half an hour of incident time

export const healthy = (w, inc) => (inc.healed ? inc.healed(w) : w.t > 30 && avg(w, 'good', 45) > 0.995 && w.user.buy > 0.98);

/** The moment the pager would go off: the first page, or a fixed time for quiet incidents. */
export function untilPaged(w, inc) {
  const log = [];
  const stop = inc.pageAt || 400;
  while (w.t < stop) {
    tick(w, inc.scn, log);
    if (!inc.pageAt && w.t > (inc.warmTo || 0) && Object.values(w.alerts).some((a) => a.page && a.firing !== null)) break;
  }
  return w.t;
}

/** Fill in the parts of a reference command that only exist at run time. */
export function fill(w, cmd) {
  return cmd.replace(/\{(\w+):([^}]+)\}/g, (_, kind, arg) => {
    if (kind === 'sha') return w.git.commits.find((c) => c.msg.startsWith(arg))?.sha || 'none';
    if (kind === 'dead') return podsOf(w, arg).find((p) => nodeOf(w, p)?.deadAt != null)?.name || 'none';
    if (kind === 'sick') return podsOf(w, arg).find((p) => p.ill)?.name || 'none';
    if (kind === 'node' && arg === 'fullest') return w.nodes.filter((n) => !n.pressure).sort((a, b) => b.disk - a.disk)[0].name;
    if (kind === 'node') return (w.nodes.find((n) => n.pressure) || w.nodes[0]).name;
    return arg;
  });
}

/** Play an incident with a list of [seconds after the page, command]. */
export function play(inc, cmds = [], secs = LIMIT) {
  const w = start(inc.scn); const paged = untilPaged(w, inc); const acts = []; const sh = {}; let healedAt = null; const out = [];
  while (w.t < secs) {
    for (const [d, c] of cmds) if (paged + d === w.t) { const line = fill(w, c); const r = exec(w, line, sh); out.push({ t: w.t, line, ...r }); for (const a of r.acts) acts.push({ at: w.t, ...a }); }
    tick(w, inc.scn, acts);
    if (healthy(w, inc)) healedAt ??= w.t; else healedAt = null;
  }
  return { w, paged, acts, healedAt, out };
}

/** The same incident with a different list of actions: what if? */
export const whatIf = (inc, acts, secs) => run(inc.scn, acts, secs);

/** Error budget lost between the page and the end, in seconds of full outage. */
export const cost = (w, from, to) => slice(w, 'bad', from, to).reduce((a, b) => a + b, 0);
