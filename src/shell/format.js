// Turning the world into the text that real tools would print.

import { noise } from '../engine/math.js';

const START = 14 * 3600; // t = 0 is 14:00:00
export const clock = (t, secs = true) => {
  const s = (((START + Math.floor(t)) % 86400) + 86400) % 86400;
  const p = (n) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}${secs ? `:${p(s % 60)}` : ''}`;
};
export const age = (secs) => {
  const s = Math.max(0, Math.floor(secs));
  if (s < 120) return `${s}s`;
  if (s < 7200) {
    const m = Math.floor(s / 60);
    return m < 10 && s % 60 ? `${m}m${s % 60}s` : `${m}m`;
  }
  if (s < 172800) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
};
export const table = (head, rows) => {
  const all = [head, ...rows].map((r) => r.map((c) => String(c ?? '')));
  const w = head.map((_, i) => Math.max(...all.map((r) => r[i].length)));
  return all
    .map((r) =>
      r
        .map((c, i) => (i === r.length - 1 ? c : c.padEnd(w[i] + 3)))
        .join('')
        .trimEnd(),
    )
    .join('\n');
};
export const pct = (x, d = 0) => `${(x * 100).toFixed(d)}%`;
export const ms = (x) => (x >= 1000 ? `${(x / 1000).toFixed(x >= 10000 ? 0 : 2)}s` : `${x.toFixed(x < 10 ? 1 : 0)}ms`);
export const bar = (x, n = 20) => '#'.repeat(Math.round(x * n)).padEnd(n, '.');

const ip = (w, name, base) => `${base}.${1 + Math.floor(noise(w.seed, name) * 250)}`;
export const podIp = (w, p) => {
  const n = w.nodes.find((x) => x.id === p.node);
  return n ? ip(w, `ip${p.id}`, `10.0.${'abc'.indexOf(n.az) + 1}`) : '<none>';
};
export const DB_HOST = 'nightjar-db.c3xq.us-east-1.rds.amazonaws.com';
export const DB_IP = '10.0.20.15';

/** The line an application writes when a call fails for a given reason. */
export function errorLine(w, app, why, i = 0) {
  const ev = 1000 + Math.floor(noise(w.seed, `ev${why}`, i + w.t) * 8999);
  const s = w.live[app];
  const T = {
    'db: timeout': `query canceled after ${s.timeout}ms: context deadline exceeded query="${app === 'catalog' ? `SELECT … FROM events WHERE id=${ev}` : app === 'checkout' ? 'INSERT INTO orders …' : 'UPDATE orders SET emailed=true …'}"`,
    'db: connect timeout': `dial tcp ${DB_IP}:5432: i/o timeout`,
    'db: refused': `dial tcp ${DB_IP}:5432: connect: connection refused`,
    'db: too many clients': 'FATAL: sorry, too many clients already (SQLSTATE 53300)',
    'db: lock wait': `canceling statement due to statement timeout: waiting for a lock on relation "${w.db.lock?.table || 'events'}"`,
    'db: overloaded': `could not get a database connection within ${s.timeout}ms: pool exhausted (size=${s.pool} idle=0)`,
    'db: disk full': 'could not extend file "base/16384/24576": No space left on device (SQLSTATE 53100)',
    'pay: timeout': `POST https://api.payments.example/v1/charges: no response after ${s.timeout}ms`,
    'pay: 429':
      'POST https://api.payments.example/v1/charges: 429 Too Many Requests: rate limit exceeded, rejected requests count towards the limit',
    'pay: refused': 'POST https://api.payments.example/v1/charges: connect: connection refused',
    'pay: 5xx': 'POST https://api.payments.example/v1/charges: 502 Bad Gateway',
    'pay: breaker open': 'payments: circuit breaker is open, failing fast',
    'catalog: timeout': `GET http://catalog/events/${ev}: no response after ${s.timeout}ms`,
    'catalog: 5xx': `GET http://catalog/events/${ev}: 500 Internal Server Error`,
    'catalog: overloaded': `GET http://catalog/events/${ev}: 503 Service Unavailable`,
    'catalog: no route to host': `GET http://catalog/events/${ev}: dial tcp 10.0.1.44:8080: connect: no route to host`,
    'checkout: timeout': `POST http://checkout/orders: no response after ${s.timeout}ms`,
    'checkout: 5xx': 'POST http://checkout/orders: 500 Internal Server Error',
    'checkout: overloaded': 'POST http://checkout/orders: 503 Service Unavailable',
    'checkout: no route to host': 'POST http://checkout/orders: dial tcp 10.0.1.61:8080: connect: no route to host',
    'dns: no such host': 'lookup catalog.default.svc.cluster.local: no such host',
  };
  if (why === 'bug') {
    return (
      {
        web: `TypeError: Cannot read properties of undefined (reading 'venueMap') at CheckoutButton (event=${ev})`,
        checkout: 'panic recovered: integer divide by zero in money.MinorUnits("JPY")',
        catalog: 'template: event.html: nil pointer',
      }[app] || 'internal error'
    );
  }
  return T[why] || why;
}

const SICK = (ev) =>
  `POST /session 500 0.9ms  session: cannot verify cookie: signing key "2026-12" is not loaded (event=${ev})`;
export function logs(w, app, n = 14, filter = null, pod = null) {
  const sick = app === 'web' ? w.pods.filter((p) => p.app === 'web' && p.ill === 'fail') : [];
  if (pod && (pod.ill === 'hang' || pod.ill === 'down')) return [`(no new lines since ${clock(w.t - 20)})`];
  const f = w.flow[app];
  const out = [];
  const fails = w.series[`${app}.fail`] || [];
  const why = Object.entries(f.by || {}).sort((a, b) => b[1] - a[1]);
  if (f.rejShare > 0.01 && f.n)
    why.push([`listen queue full, rejected request (queue=${w.live[app].queueMax})`, f.rejShare]);
  for (let i = n - 1; i >= 0; i--) {
    const t = w.t - Math.ceil(i / 2) - 1;
    const share = fails[t - w.series.t0] ?? 0;
    const roll = noise(w.seed, `log${app}`, t * 7 + i);
    const at = `${clock(t)}.${String(Math.floor(noise(w.seed, 'ms', t * 13 + i) * 1000)).padStart(3, '0')}Z`;
    if (sick.length && (pod ? pod.ill === 'fail' : roll < 0.3)) {
      out.push(
        `${at} ERROR ${pod ? '' : `[${sick[0].name}] `}${SICK(1000 + Math.floor(roll * 8999)).replace('POST /session', 'GET /')}`,
      );
      continue;
    }
    // Show failures at least now and then once they are more than a rounding error.
    if (why.length && share > 0.0005 && roll < Math.max(share, 0.22)) {
      let pick = noise(w.seed, 'why', t + i) * why.reduce((s, x) => s + x[1], 0);
      let r = why[0][0];
      for (const [k, v] of why) {
        if (pick < v) {
          r = k;
          break;
        }
        pick -= v;
      }
      out.push(`${at} ERROR ${errorLine(w, app, r, i)}`);
    } else {
      const ev = 1000 + Math.floor(roll * 8999);
      const took = Math.max(1, f.p50 * (0.5 + noise(w.seed, 'took', t + i) * 1.6)).toFixed(0);
      out.push(
        `${at} INFO  ${{ web: `GET /events/${ev} 200 ${took}ms`, catalog: `GET /events/${ev} 200 ${took}ms cache=${noise(w.seed, 'hit', t + i) < w.redis.hit ? 'hit' : 'miss'}`, checkout: `POST /orders 201 ${took}ms order=ord_${ev}`, worker: `sent email order=ord_${ev}` }[app]}`,
      );
      if (w.live[app].logLevel === 'debug')
        out.push(`${at} DEBUG wrote request dump to /tmp/dumps/${ev}.json (${40 + Math.floor(roll * 60)} KiB)`);
    }
  }
  return filter ? out.filter(filter) : out;
}
