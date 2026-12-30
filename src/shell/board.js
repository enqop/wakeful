// The board, in letters: the whole system on one screen of a terminal.

import { slice } from '../engine/index.js';
import { age, clock, ms } from './format.js';

const SPARK = '▁▂▃▄▅▆▇█';
/** A row of small bars. `low` and `high` are fixed, so that a flat line looks flat. */
export function spark(xs, low = 0, high = 1, width = 40) {
  if (!xs.length) return '';
  const n = Math.max(1, Math.ceil(xs.length / width));
  const out = [];
  for (let i = xs.length % n; i < xs.length; i += n) {
    const part = xs.slice(i, i + n);
    const v = part.reduce((a, b) => a + b, 0) / part.length;
    out.push(SPARK[Math.max(0, Math.min(7, Math.round(((v - low) / (high - low || 1)) * 7)))]);
  }
  return out.join('');
}
const gauge = (x, n = 10) => {
  const k = Math.max(0, Math.min(n, Math.round(x * n)));
  return '█'.repeat(k) + '░'.repeat(n - k);
};
const pc = (x) => (x > 0 && x < 0.005 ? '<1%' : `${Math.round(x * 100)}%`);

/** The numbers on the board, for programs. */
export function readings(w) {
  const v = (k) => slice(w, k, w.t - 1, w.t)[0] ?? 0;
  const app = (a) => ({
    pods: v(`${a}.n`),
    of: v(`${a}.pods`),
    cpu: v(`${a}.util`),
    workersBusy: v(`${a}.busy`),
    failing: v(`${a}.fail`),
    slowest1pctMs: Math.round(v(`${a}.p99`)),
    perSecond: Math.round(v(`${a}.arr`)),
  });
  return {
    time: clock(w.t),
    t: w.t,
    visitorsPerSecond: Math.round(v('rps')),
    goodRequests: v('good'),
    canBrowse: v('browse'),
    canBuy: v('buy'),
    slowest1pctMs: Math.round(v('user.p99')),
    ...(w.gw ? { gateway: { engine: w.gw.spec.engine, errorsPerSecond: Math.round(v('gw.errors') * v('rps')) } } : {}),
    web: app('web'),
    catalog: app('catalog'),
    checkout: app('checkout'),
    worker: app('worker'),
    queue: { waiting: Math.round(v('queue.depth')), oldestSeconds: Math.round(v('queue.age')) },
    redis: { hitRate: v('redis.hit') },
    database: {
      cpu: v('db.util'),
      connections: v('db.conns'),
      wanted: v('db.want'),
      limit: w.db.maxConn,
      failing: v('db.fail'),
    },
    payments: { callsPerSecond: Math.round(v('pay.arr')), failing: v('pay.fail') },
    podsWaitingForAMachine: v('pending'),
    alerts: Object.values(w.alerts)
      .filter((a) => a.firing !== null)
      .map((a) => ({ name: a.name, since: clock(a.firing), pages: !!a.page, say: a.say })),
  };
}

export function board(w, back = 240) {
  const r = readings(w);
  const row = (name, busy, what, rest) =>
    `  ${name.padEnd(10)}${gauge(busy)} ${pc(busy).padStart(4)} ${what.padEnd(9)}${rest}`;
  const app = (a) => {
    const x = r[a];
    return row(
      a,
      Math.max(x.cpu, x.workersBusy),
      x.workersBusy > x.cpu ? 'workers' : 'CPU',
      `${String(x.of < x.pods || x.of > x.pods ? `${x.pods} of ${x.of}` : x.pods).padStart(7)} pods   failing ${pc(x.failing).padStart(4)}   slowest 1% ${ms(x.slowest1pctMs)}`,
    );
  };
  const from = Math.max(-60, w.t - back);
  return [
    `  good requests ${pc(r.goodRequests).padStart(4)}  ${spark(slice(w, 'good', from, w.t))}  last ${age(w.t - from)}`,
    `  visitors ${r.visitorsPerSecond}/s, slowest 1% wait ${ms(r.slowest1pctMs)}. Can browse: ${pc(r.canBrowse)}. Can buy: ${pc(r.canBuy)}.`,
    '',
    r.gateway ? `  ${'gateway'.padEnd(10)}${r.gateway.engine}, ${r.gateway.errorsPerSecond} errors/s of its own` : null,
    app('web'),
    app('catalog'),
    app('checkout'),
    app('worker'),
    `  ${'queue'.padEnd(10)}${r.queue.waiting} waiting, oldest ${age(r.queue.oldestSeconds)}`,
    row('redis', r.redis.hitRate, 'hits', ''),
    row(
      'database',
      r.database.cpu,
      'CPU',
      `${`${r.database.connections}/${r.database.limit}`.padStart(7)} connections, ${Math.round(r.database.wanted)} wanted`,
    ),
    `  ${'payments'.padEnd(10)}${r.payments.callsPerSecond} calls/s, failing ${pc(r.payments.failing)}`,
    r.podsWaitingForAMachine ? `  ${r.podsWaitingForAMachine} pods have no machine to run on` : null,
    '',
    r.alerts.length
      ? r.alerts.map((a) => `  ${a.pages ? 'PAGE  ' : 'ticket'}  ${a.since}  ${a.say}`).join('\n')
      : '  No alerts firing.',
  ]
    .filter((x) => x !== null)
    .join('\n');
}
