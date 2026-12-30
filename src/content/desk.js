// Running an incident: the clock, the shell, the record of what was done, and
// the honest look back afterwards.

import { start, tick, run, slice, avg, podsOf, nodeOf, ACTIONS } from '../engine/index.js';
import { exec, age, clock } from '../shell/index.js';
import { PLACES, CAUSES } from './incidents.js';

export const LIMIT = 1800; // half an hour of incident time

export const healthy = (w, inc) =>
  inc.healed ? inc.healed(w) : w.t > 30 && avg(w, 'good', 45) > 0.995 && w.user.buy > 0.98;

/** The moment the pager would go off: the first page, or a fixed time for quiet incidents. */
export function untilPaged(w, inc) {
  const log = [];
  const stop = inc.pageAt || 400;
  while (w.t < stop) {
    tick(w, inc.scn, log);
    if (!inc.pageAt && w.t > (inc.warmTo || 0) && Object.values(w.alerts).some((a) => a.page && a.firing !== null))
      break;
  }
  return w.t;
}

/** Fill in the parts of a reference command that only exist at run time. */
export function fill(w, cmd) {
  return cmd.replace(/\{(\w+):([^}]+)\}/g, (_, kind, arg) => {
    if (kind === 'sha') return w.git.commits.find((c) => c.msg.startsWith(arg))?.sha || 'none';
    if (kind === 'dead') return podsOf(w, arg).find((p) => nodeOf(w, p)?.deadAt != null)?.name || 'none';
    if (kind === 'sick') return podsOf(w, arg).find((p) => p.ill)?.name || 'none';
    if (kind === 'node' && arg === 'fullest')
      return w.nodes.filter((n) => !n.pressure).sort((a, b) => b.disk - a.disk)[0].name;
    if (kind === 'node') return (w.nodes.find((n) => n.pressure) || w.nodes[0]).name;
    return arg;
  });
}

/** Play an incident with a list of [seconds after the page, command]. */
export function play(inc, cmds = [], secs = LIMIT) {
  const w = start(inc.scn);
  const paged = untilPaged(w, inc);
  const acts = [];
  const sh = {};
  let healedAt = null;
  const out = [];
  while (w.t < secs) {
    for (const [d, c] of cmds)
      if (paged + d === w.t) {
        const line = fill(w, c);
        const r = exec(w, line, sh);
        out.push({ t: w.t, line, ...r });
        for (const a of r.acts) acts.push({ at: w.t, ...a });
      }
    tick(w, inc.scn, acts);
    if (healthy(w, inc)) healedAt ??= w.t;
    else healedAt = null;
  }
  return { w, paged, acts, healedAt, out };
}

/** The same incident with a different list of actions: what if? */
export const whatIf = (inc, acts, secs) => run(inc.scn, acts, secs);

/** Error budget lost between the page and the end, in seconds of full outage. */
export const cost = (w, from, to) => slice(w, 'bad', from, to).reduce((a, b) => a + b, 0);

// --- looking back ---------------------------------------------------------------

const CHANGES = new Set([
  'push',
  'set',
  'undo',
  'restart',
  'deletePod',
  'cordon',
  'drain',
  'argo',
  'tf',
  'aws',
  'shed',
  'flag',
  'pooler',
  'reboot',
  'killQuery',
  'flush',
  'purge',
  'dropPoison',
  'cleanDisk',
  'renew',
  'fixSolver',
  'patch',
]);
/** Everything typed that changed something, one entry per command. */
export function movesOf(log) {
  const out = [];
  for (const a of log) {
    if (!CHANGES.has(a.do)) continue;
    const m = out.find((x) => x.at === a.at && x.line === a.line);
    if (m) m.acts.push(a);
    else out.push({ at: a.at, line: a.line, acts: [a], on: true });
  }
  return out;
}
/** What a run cost its visitors between the page and `to`, and how to say it. */
export const damage = (inc, w, paged, to) =>
  inc.metric
    ? slice(w, inc.metric[0], paged, to).reduce((s, v) => s + v, 0) / Math.max(1, to - paged)
    : cost(w, paged, to);
export const amount = (inc, x) =>
  inc.metric ? `${age(x)} average wait` : `${x < 10 ? x.toFixed(1) : Math.round(x)} s`;

/** Which moves mattered? Each one is judged by replaying the whole incident without it. */
export function judge(inc, log, move, you, paged, to) {
  const c =
    damage(
      inc,
      whatIf(
        inc,
        log.filter((a) => !move.acts.includes(a)),
        to,
      ),
      paged,
      to,
    ) - you;
  const small = inc.metric ? 5 : Math.max(0.3, you * 0.03);
  if (Math.abs(c) < small) return ['no', 'made no difference'];
  return c > 0
    ? ['good', inc.metric ? 'this is what helped' : `saved ${amount(inc, c)} of outage`]
    : ['bad', inc.metric ? 'made it worse' : `cost ${amount(inc, -c)} of outage`];
}
export const placeName = (x) => PLACES.find((y) => y[0] === x)?.[1] ?? x;
export const causeName = (x) => (CAUSES.find((y) => y[0] === x)?.[1] ?? x).toLowerCase();
/** Did the written hypothesis name the place and the cause? "half" means one of the two. */
export const named = (inc, h) => {
  if (!h) return 'none';
  const a = inc.where.includes(h.where);
  const b = inc.cause.includes(h.cause);
  return a && b ? 'yes' : a || b ? 'half' : 'no';
};

/** For how long almost nobody could do it, in seconds, between the page and `to`. */
export const dark = (w, what, from, to) => slice(w, what, from, to).filter((v) => v < 0.1).length;

/** A post-mortem with the timeline filled in and the thinking left open. */
export function draft(inc, w, { paged, healed, moves, notes }) {
  const T = w.t;
  const m = (x) => `${Math.floor(x / 60)}:${String(Math.round(x % 60)).padStart(2, '0')}`;
  return [
    `# ${inc.title}`,
    '',
    `**Impact:** ${inc.metric ? `emails up to ${age(Math.max(...slice(w, inc.metric[0], paged, T)))} late` : `${amount(inc, cost(w, paged, T))} of full outage, worst minute ${Math.round(Math.max(...slice(w, 'bad', paged, T)) * 100)}% of requests failing`}`,
    `**Duration:** ${healed !== null ? `${m(healed - paged)} from page to recovery` : 'not resolved'}`,
    '',
    '## Timeline',
    '',
    ...[
      [paged, `Paged: ${inc.page}`],
      ...moves.map((x) => [x.at, `\`${x.line}\``]),
      ...notes,
      ...(healed !== null ? [[healed, 'Recovered']] : []),
    ]
      .sort((a, b) => a[0] - b[0])
      .map(([t, s]) => `- ${clock(t)} ${s}`),
    '',
    '## What happened',
    '',
    '(In your own words. What made this possible, not who did it.)',
    '',
    '## Why did it take as long as it did?',
    '',
    '## What went well, and where were we lucky?',
    '',
    '## What will we change?',
    '',
    '- ',
  ].join('\n');
}

// --- is it a fair incident? -----------------------------------------------------

/**
 * Plays an incident every way its author describes and reports what is not true.
 * An empty list means: it does not end by itself, the answer works, and the
 * tempting wrong moves do not. Nobody has to take the author's word for it.
 */
export function unfair(inc) {
  const out = [];
  const nothing = play(inc, [], 1500);
  if (nothing.paged >= (inc.pageAt || 400))
    if (!inc.pageAt) out.push('Nothing pages anyone within 400 seconds. Make it hurt more, or set "pageAt".');
  if (nothing.healedAt !== null && !inc.slowly)
    out.push(`It ends by itself at ${nothing.healedAt} s, with nobody doing anything.`);
  const left = nothing.healedAt ?? 1500;
  const loss = (p) => cost(p.w, 0, 1500);
  const broken = (p) =>
    p.out
      .filter((o) => o.bad || /none/.test(o.line.replace('--sync-policy none', '')))
      .map((o) => `"${o.line}" says: ${o.out}`);
  for (const [say, cmds] of [['The answer', inc.fix], ...(inc.also || []).map((a) => [a.say, a.cmds])]) {
    const p = play(inc, cmds, 1500);
    out.push(...broken(p).map((x) => `${say}: ${x}`));
    if (p.healedAt === null || p.healedAt >= left - 200)
      out.push(`${say}: does not end it${p.healedAt === null ? '' : ` in time (${p.healedAt} s)`}.`);
    else if (!inc.calm && loss(nothing) >= 2 && loss(p) >= 0.75 * loss(nothing))
      out.push(`${say}: ends it, but costs nearly as much as doing nothing.`);
  }
  for (const m of inc.wrong || []) {
    const p = play(inc, m.cmds, 1500);
    out.push(...broken(p).map((x) => `${m.say}: ${x}`));
    if (p.healedAt !== null && p.healedAt <= left - 30)
      out.push(`"${m.say}" is listed as a wrong move, but it ends the incident at ${p.healedAt} s.`);
  }
  return out;
}

/** The words an incident needs before anyone can play it. */
export function incomplete(inc) {
  const out = [];
  for (const k of ['id', 'title', 'page', 'brief', 'what', 'tell', 'lesson'])
    if (typeof inc[k] !== 'string' || !inc[k]) out.push(`"${k}" is missing.`);
  if (!inc.scn || typeof inc.scn !== 'object') out.push('"scn" is missing: what happens, and when.');
  for (const [k, n] of [
    ['fix', 1],
    ['hints', 3],
    ['prevent', 1],
    ['where', 1],
    ['cause', 1],
  ])
    if (!Array.isArray(inc[k]) || inc[k].length < n) out.push(`"${k}" needs at least ${n}.`);
  for (const x of inc.where || [])
    if (!PLACES.some(([k]) => k === x)) out.push(`where: "${x}" is not one of ${PLACES.map(([k]) => k).join(', ')}.`);
  for (const x of inc.cause || [])
    if (!CAUSES.some(([k]) => k === x)) out.push(`cause: "${x}" is not one of ${CAUSES.map(([k]) => k).join(', ')}.`);
  for (const a of [...(inc.scn?.setup || []), ...(inc.scn?.events || [])])
    if (!ACTIONS.includes(a.do)) out.push(`"${a.do}" is not something that can happen here. See docs/scenarios.md.`);
  return out;
}
