// Traffic. One tick is one second of requests moving through the system.
//
// Nothing here knows about "outages". Each service is a queue in front of a
// limited number of workers, each worker is held for as long as the things it
// calls take to answer, and callers give up and try again. Retry storms,
// cascades, stampedes and recoveries that never come all follow from that.
//
// Demand is computed from the visitors downwards, using what each dependency
// looked like a second ago. Latency and failure are then computed from the
// bottom upwards, using this second's demand.

import { clamp, jitter, tailOver, quantile, meanOf, waitFor } from './math.js';
import { APPS, DB_CLASSES, RELEASES } from './world.js';
import { stepDoor, pinned } from './door.js';
import { capacity, shareCpu, traits, podsOf, specOf } from './cluster.js';

const FAST = 4; // ms for a refusal to come back
const CONNECT = 300; // ms spent trying to open a connection to a machine that is gone
const READ_MS = 20;
const WRITE_MS = 5; // database CPU per query
const N1_MS = 2.5; // each small query of an N+1

const edgeOf = (w, from, to) =>
  (w.edges[`${from}>${to}`] ??= {
    from,
    to,
    f: 0,
    slow: 0,
    fast: 0,
    first: 0,
    sent: 0,
    attempts: 1,
    late: [],
    open: 0,
    trips: 0,
    hold: 0,
    final: 0,
    why: null,
  });

/** Turn "I need this many answers" into "this many requests go out", counting retries. */
function send(w, e, first, s) {
  const R = s.retries;
  const f = e.f;
  e.first = first;
  if (s.breaker) {
    if (e.open > 0) {
      e.open--;
      const probe = first * 0.05;
      e.sent = probe;
      e.attempts = 0.05;
      e.short = 0.95;
      e.granted = 0;
      return probe;
    }
    e.trips = f > 0.5 ? e.trips + 1 : 0;
    if (e.trips >= 5) {
      e.open = 10;
      e.trips = 0;
    }
  }
  e.short = 0;
  let extra = 0;
  if (s.backoff) {
    // Full jitter: attempt k is spread over the 2^k seconds after the failure.
    const now = e.late.shift() || [];
    let prev = first;
    for (let k = 1; k <= R; k++) {
      const width = 2 ** k;
      for (let i = 0; i < width; i++) {
        (e.late[i] ??= [])[k] = (e.late[i][k] || 0) + (prev * f) / width;
      }
      prev = now[k] || 0;
      extra += prev;
    }
  } else {
    let p = first;
    for (let k = 1; k <= R; k++) {
      p *= f;
      extra += p;
    }
  }
  const wanted = extra;
  if (s.retryBudget) extra = Math.min(extra, (first * s.retryBudget) / 100);
  e.granted = wanted > 1e-9 ? extra / wanted : 1;
  e.sent = first + extra;
  e.attempts = first > 1e-9 ? e.sent / first : 1;
  return e.sent;
}

/** What one attempt looks like from the caller's side of the wire. */
function look(w, e, s, dep, o = {}) {
  const timeout = s.timeout;
  const gone = dep.dead || 0;
  const fast = 1 - (1 - (o.refused || 0)) * (1 - (dep.rejShare || 0)) * (1 - gone);
  const late = 1 - (1 - clamp(tailOver(dep, timeout))) * (1 - (o.silent || 0));
  const fastMs = fast > 0 ? FAST + (CONNECT * gone) / fast : FAST;
  const err = clamp((dep.fail || 0) + (o.err || 0));
  e.timeout = timeout;
  e.fast = fast;
  e.slow = late;
  e.dist = dep;
  e.err = err;
  e.f = clamp(1 - (1 - fast) * (1 - late) * (1 - err));
  const R = s.retries;
  let final = e.f ** (R + 1);
  if (e.granted < 1) final = e.f * (1 - e.granted) + e.granted * final;
  e.final = e.short ? e.short + (1 - e.short) * e.f : final;
  const one = fast * fastMs + (1 - fast) * ((1 - late) * Math.min(meanOf(dep), timeout) + late * timeout);
  const pause = s.backoff ? e.f * 500 + e.f ** 2 * 1000 * (R > 1) : 0;
  e.hold = e.short ? e.short * 1 + (1 - e.short) * one : one * Math.max(1, e.attempts) + pause;
  // Why it failed, in the words the logs will use.
  const parts = [
    [late, o.silentWhy || 'timeout'],
    [o.refused || 0, o.refusedWhy || 'refused'],
    [dep.rejShare || 0, 'overloaded'],
    [err, o.errWhy || '5xx'],
    [gone, 'no route to host'],
  ];
  parts.sort((a, b) => b[0] - a[0]);
  e.why = e.short ? 'breaker open' : parts[0][0] > 0.0005 ? parts[0][1] : null;
  return e;
}

/**
 * The latency a dependency adds at quantile p of all requests, when only a
 * share `q` of requests call it at all. This is why an 8% cache miss is
 * invisible in the median and is the whole story at p99.
 */
function adds(e, q, p) {
  if (!e.dist) return 0;
  const R = Math.round(Math.max(0, e.attempts > 1.0001 ? (e.maxTries || 1) - 1 : (e.maxTries || 1) - 1));
  const reach = q * (1 - e.fast) * (1 - (e.short || 0));
  let k = 0;
  while (k < R + 1 && reach * e.slow ** (k + 1) >= 1 - p) k++;
  let ms = k * e.timeout;
  if (k < R + 1) {
    const share = reach * e.slow ** k;
    ms += share > 1 - p ? Math.min(quantile(e.dist, 1 - (1 - p) / share), e.timeout) : 0;
  }
  return ms;
}

/** A queue, a set of workers, and a CPU. Returns what got done in this second. */
function serve(f, arr, slots, holdMs, cpuRps, queueMax) {
  const mu = Math.max(1e-6, Math.min(slots / (holdMs / 1000), cpuRps));
  const all = arr + f.q;
  const done = Math.min(all, mu);
  let q = all - done;
  const rej = Math.max(0, q - queueMax);
  q -= rej;
  Object.assign(f, { arr, done, rej, q, mu, wait: Math.min(60000, (q / mu) * 1000) });
  f.rejShare = arr > 1e-9 ? clamp(rej / arr) : 0;
}

/** The latency at quantile p when requests come in several kinds: [how many, { p50, p99 }]. */
export function mix(parts, p) {
  const total = parts.reduce((x, y) => x + y[0], 0);
  if (!total) return 1;
  let lo = 0;
  let hi = 13; // e^13 ms is seven minutes
  for (let i = 0; i < 44; i++) {
    const m = (lo + hi) / 2;
    const over =
      parts.reduce((x, [n, d]) => x + n * tailOver({ p50: Math.max(1, d.p50), p99: d.p99 }, Math.exp(m)), 0) / total;
    if (over > 1 - p) lo = m;
    else hi = m;
  }
  return Math.exp((lo + hi) / 2);
}

export function surge(w) {
  let x = 1;
  for (const s of w.users.surges) {
    const age = w.t - s.at;
    const ramp = s.ramp || 1;
    if (age < 0 || (s.dur && age > s.dur + ramp)) continue;
    const up = clamp(age / ramp);
    const down = s.dur ? clamp((s.dur + ramp - age) / ramp) : 1;
    x += (s.x - 1) * Math.min(up, down);
  }
  return x;
}

export function stepFlow(w) {
  const F = w.flow;
  const { t, seed } = w;
  const cap = {};
  const spec = {};
  for (const a of APPS) {
    cap[a] = capacity(w, a);
    spec[a] = cap[a].spec;
    // A pod that disappears takes the requests it was holding with it.
    const before = F[a].n ?? cap[a].n;
    F[a].lost = 0;
    if (cap[a].n < before && before > 0) {
      F[a].lost = F[a].q * (1 - cap[a].n / before);
      F[a].q *= cap[a].n / before;
    }
    F[a].n = cap[a].n;
    F[a].slots = cap[a].slots;
    F[a].eps = cap[a].eps;
  }

  // --- demand, from the visitors down ------------------------------------
  const E = (a, b) => edgeOf(w, a, b);
  const rps = w.users.rps * surge(w) * jitter(seed, 'users', t, 0.03);
  const certOk = t < w.cert.expiresAt;
  const reached = (certOk ? 1 : 0) * (1 - w.dns.stale);
  const shed = clamp(w.edge.shed / 100);
  const entering = rps * reached * (1 - shed);

  const uw = E('users', 'web');
  uw.maxTries = w.users.retries + 1;
  let webArr = send(w, uw, entering, { retries: w.users.retries });
  // With a gateway in the cluster, some requests never reach a web pod, and a sick pod's share is lost there.
  const atDoor = webArr;
  const gate = w.gw ? stepDoor(w, webArr, (F.web.hold || 60) / 1000) : null;
  if (gate) {
    const c = cap.web;
    const n = gate.okPods.length;
    const k = c.n ? n / c.n : 0;
    webArr = gate.toWeb;
    Object.assign(c, { up: gate.okPods, n, slots: c.slots * k, queueMax: c.queueMax * k, dead: 0, cold: 0 });
    F.web.n = n;
    F.web.slots = c.slots;
    F.web.eps = w.gw.known;
    w.gw.lostRps =
      (1 - w.users.checkoutShare) * gate.lost.get * atDoor + w.users.checkoutShare * gate.lost.post * atDoor;
    w.gw.worst = gate.worst;
  }

  const demand = {};
  const need = (a, arr) => {
    demand[a] = { up: cap[a].up, per: cap[a].n ? (arr * cap[a].cpuMs * 1.25) / cap[a].n : 0 };
  };
  // CPU is shared before anyone is served, so guess each app's demand from its arrivals.
  need('web', webArr + F.web.q);
  need('catalog', (F.catalog.arr || webArr) + F.catalog.q);
  need('checkout', (F.checkout.arr || webArr * w.users.checkoutShare) + F.checkout.q);
  need('worker', F.worker.arr || 1);
  const grant = shareCpu(w, demand);
  const cpuRps = (a) => (cap[a].n ? grant[a] / cap[a].cpuMs : 0);

  const run = (a, arr, holdDeps) => {
    const c = cap[a];
    const live = arr * (1 - c.dead) * (1 - c.cold);
    const f = F[a];
    const lim = c.n ? grant[a] / c.n : 0;
    if (!c.n) {
      Object.assign(f, {
        arr,
        done: 0,
        rej: arr,
        q: 0,
        mu: 0,
        wait: 0,
        rejShare: 1,
        cpu: 0,
        util: 0,
        busy: 0,
        conc: 0,
        thr: 0,
        own50: 1,
        own99: 2,
        hold: 0,
      });
      f.dead = 0;
      return;
    }
    serve(f, live, c.slots, c.cpuMs + holdDeps, cpuRps(a), c.queueMax);
    f.arr = arr;
    f.rejShare = clamp(f.rejShare + c.cold * (1 - c.dead));
    f.dead = c.dead;
    f.cpu = (f.done * c.cpuMs) / 1000;
    f.util = clamp((f.cpu * 1000) / c.n / Math.max(1, Math.min(lim, c.spec.cpuLimit || lim)));
    f.hold = c.cpuMs + holdDeps;
    f.conc = (f.done * f.hold) / 1000;
    f.busy = clamp(f.conc / c.slots);
    // CPU limits are enforced in 100 ms slices. Demand is bursty, so a pod
    // that averages half its limit still runs out in some slices and stalls.
    f.thr = c.spec.cpuLimit ? clamp((3 * f.util - 1) / 2) : 0;
    const cores = Math.max(1, lim / 1000);
    const cw = Math.max(0, waitFor(c.cpuMs * Math.max(1, 1000 / Math.max(50, lim)), f.util, cores) - f.wait);
    const sw = Math.max(0, waitFor(f.hold, f.busy, Math.max(1, c.slots / c.n)) - f.wait);
    f.own50 = c.cpuMs * 0.8 + cw * 0.7 + sw * 0.7 + f.wait + (f.thr > 0.5 ? (f.thr - 0.5) * 60 : 0);
    f.own99 = c.cpuMs * 2.2 + cw * 4.6 + sw * 4.6 + f.wait * 1.1 + Math.min(1, f.thr * 1.4) * 95;
  };

  /** Catalog again, but each pod gets the share of its own connections instead of an equal one. */
  const one2one = (arr, holdDeps) => {
    const c = cap.catalog;
    const f = F.catalog;
    const hold = c.cpuMs + holdDeps;
    const lim = grant.catalog / c.n;
    const Q = (w.pinq ??= {});
    const each = [];
    pinned(w, cap.web.up, c.up).forEach((s, i) => {
      const g = { q: Q[c.up[i].id] || 0 };
      serve(g, arr * s, c.slots / c.n, hold, lim / c.cpuMs, c.queueMax / c.n);
      g.id = c.up[i].id;
      g.util = clamp((g.done * c.cpuMs) / Math.min(lim, c.spec.cpuLimit || lim));
      g.busy = clamp((g.done * hold) / 1000 / (c.slots / c.n));
      const cw = Math.max(0, waitFor(c.cpuMs, g.util, 1) - g.wait);
      g.p50 = c.cpuMs * 0.8 + cw * 0.7 + g.wait;
      g.p99 = c.cpuMs * 2.2 + cw * 4.6 + g.wait * 1.1;
      each.push(g);
    });
    w.pinq = Object.fromEntries(each.map((g) => [g.id, g.q]));
    const sum = (k) => each.reduce((x, g) => x + g[k], 0);
    const parts = each.filter((g) => g.done > 0.01).map((g) => [g.done, g]);
    Object.assign(f, {
      done: sum('done'),
      rej: sum('rej'),
      q: sum('q'),
      wait: parts.reduce((x, [n, g]) => x + n * g.wait, 0) / Math.max(0.01, sum('done')),
      rejShare: arr > 0 ? clamp(sum('rej') / arr) : 0,
      own50: mix(parts, 0.5),
      own99: mix(parts, 0.99),
      hot: Math.max(...each.map((g) => g.util)),
      each: each.map((g) => [g.id, g.done, g.util]),
    });
    f.cpu = (f.done * c.cpuMs) / 1000;
    f.util = clamp((f.cpu * 1000) / c.n / Math.min(lim, c.spec.cpuLimit || lim));
    f.conc = (f.done * hold) / 1000;
    f.busy = clamp(f.conc / c.slots);
  };

  const wc = E('web', 'catalog');
  const wk = E('web', 'checkout');
  const cr = E('catalog', 'redis');
  const cd = E('catalog', 'db');
  const kp = E('checkout', 'pay');
  const kd = E('checkout', 'db');
  const kq = E('checkout', 'queue');
  const jd = E('worker', 'db');
  for (const [e, a] of [
    [wc, 'web'],
    [wk, 'web'],
    [cr, 'catalog'],
    [cd, 'catalog'],
    [kp, 'checkout'],
    [kd, 'checkout'],
    [kq, 'checkout'],
    [jd, 'worker'],
  ])
    e.maxTries = spec[a].retries + 1;

  const share = w.users.checkoutShare;
  run('web', webArr, (wc.hold || 20) + share * (wk.hold || 200));
  const catArr = send(w, wc, F.web.done, spec.web);
  const miss = w.redis.up ? 1 - w.redis.max * w.redis.warm * (w.redis.fit ?? 1) : 1;
  w.redis.hit = 1 - miss;
  run('catalog', catArr, 1 + miss * (cd.hold || 25));
  if (spec.web.grpc && cap.catalog.n && cap.web.n) one2one(catArr, 1 + miss * (cd.hold || 25));
  send(w, cr, F.catalog.done, { retries: 0 });
  let missRps = F.catalog.done * miss;
  if (w.flags.coalesce) {
    // Single-flight: a second request for a page already being fetched waits for the first.
    const inFlight = (missRps * Math.min(2000, F.db.mean || 25)) / 1000;
    missRps /= 1 + inFlight * 0.6;
  }
  const reads = send(w, cd, missRps, spec.catalog);
  const buyArr = send(w, wk, F.web.done * share, spec.web);
  const payNow = !w.flags.payLater;
  run('checkout', buyArr, (payNow ? kp.hold || 190 : 0) + 2 * (kd.hold || 6) + 3);
  const payArr = payNow ? send(w, kp, F.checkout.done, spec.checkout) : 0;
  const writes = send(w, kd, F.checkout.done * 2, spec.checkout);
  send(w, kq, F.checkout.done * (F.checkout.good ?? 1), { retries: 0 });

  // --- the queue and its worker ------------------------------------------
  const Q = w.queue;
  const incoming = kq.first;
  const jobs = Q.depth + incoming;
  const wcap = cap.worker;
  run('worker', 0, 150 + (jd.hold || 6));
  const canDo = wcap.n ? Math.min(wcap.slots / ((wcap.cpuMs + 150 + (jd.hold || 6)) / 1000), cpuRps('worker')) : 0;
  const pulled = Math.min(jobs, canDo);
  const okJobs = pulled * (1 - (jd.final || 0));
  Q.depth = Math.max(0, jobs - okJobs);
  Q.sent += okJobs;
  Q.rate = okJobs;
  Q.age = Q.depth < 2 ? 0 : Q.depth / Math.max(0.5, incoming || F.queue.arr || 0.5);
  Object.assign(F.queue, { arr: incoming, done: okJobs, q: Q.depth, p50: 8, p99: 20, mean: 9, fail: 0, rejShare: 0 });
  Object.assign(F.worker, {
    arr: pulled,
    done: pulled,
    cpu: (pulled * wcap.cpuMs) / 1000,
    util: wcap.n ? clamp((pulled * wcap.cpuMs) / wcap.n / (spec.worker.cpuLimit || 1000)) : 0,
    busy: canDo ? clamp(pulled / canDo) : 0,
    conc: (pulled * 180) / 1000,
    q: 0,
  });
  const jobWrites = send(w, jd, pulled, spec.worker);

  // --- the database -------------------------------------------------------
  const D = w.db;
  const db = F.db;
  const cls = DB_CLASSES[w.aws.db_instance_class];
  const open = w.aws.db_allow_from_nodes;
  const dbUp = t >= D.downUntil;
  const pods = (a) =>
    podsOf(w, a).filter((p) => p.started !== null && w.nodes.find((n) => n.id === p.node)?.deadAt === null);
  const wanted =
    ['catalog', 'checkout', 'worker'].reduce((s, a) => s + pods(a).reduce((x, p) => x + specOf(w, p).pool, 0), 0) + 6;
  const limit = D.maxConn;
  D.wantConns = wanted;
  D.conns = D.pooler ? Math.min(60, wanted) : Math.min(wanted, limit);
  const turned = !D.pooler && wanted > limit ? (wanted - limit) / wanted : 0;
  const lock = D.lock;
  const blocked = (a) => (lock && lock.blocks.includes(a) ? 1 : 0);
  const live = open && dbUp && D.diskPct < 100 ? 1 : 0;
  const r = reads * live * (1 - turned) * (1 - blocked('catalog'));
  const wr = (writes * (1 - blocked('checkout')) + jobWrites * (1 - blocked('worker'))) * live * (1 - turned);
  const readMs = READ_MS * D.slow + cap.catalog.queries * N1_MS;
  const heavy = D.heavy ? D.heavy.cores : 0;
  const total = r + wr;
  const ms = total > 0.01 ? (r * readMs + wr * WRITE_MS) / total : READ_MS;
  // More queries at once than cores means more switching between them.
  const backends = Math.min(D.conns, db.active || 0);
  const thrash = 1 + 0.25 * clamp((backends / cls.vcpu - 8) / 60);
  const cores = Math.max(0.2, cls.vcpu - heavy);
  serve(db, total, 1e6, ms * thrash, (cores * 1000) / (ms * thrash), Math.max(10, D.conns - 6));
  db.util = clamp((db.done * ms * thrash) / 1000 / cls.vcpu + heavy / cls.vcpu);
  db.cpu = db.util * cls.vcpu;
  const rho = clamp((db.done * ms * thrash) / 1000 / cores);
  // Random bunching matters until there is a standing queue; then the queue is the wait.
  const dw = Math.max(0, waitFor(ms, rho, cores) - db.wait);
  db.p50 = ms * thrash * 0.75 + dw * 0.7 + db.wait + 0.8;
  db.p99 = Math.max(readMs * 1.6, ms * 3) + dw * 4.6 + db.wait * 1.1;
  db.mean = ms * thrash + dw + db.wait;
  db.fail = 0;
  db.dead = 0;
  db.active = db.q + Math.min(cores, (db.done * ms) / 1000) + (lock ? lock.waiting : 0);
  if (lock) lock.waiting = Math.min(D.conns - 6, (lock.waiting || 0) + 4);
  D.readMs = readMs;
  const readDist = {
    ...db,
    p50: readMs * thrash * 0.8 + dw * 0.7 + db.wait,
    p99: readMs * thrash * 1.9 + dw * 4.6 + db.wait * 1.1,
  };
  const writeDist = { ...db, p50: WRITE_MS * 0.8 + dw * 0.7 + db.wait, p99: WRITE_MS * 3 + dw * 4.6 + db.wait * 1.1 };
  const dbView = (a) => ({
    refused: dbUp ? turned : 1,
    refusedWhy: dbUp ? 'too many clients' : 'refused',
    silent: !open ? 1 : blocked(a),
    silentWhy: !open ? 'connect timeout' : blocked(a) ? 'lock wait' : 'timeout',
    err: D.diskPct >= 100 && a !== 'catalog' ? 1 : 0,
    errWhy: 'disk full',
  });

  // --- payments, somebody else's computer ---------------------------------
  const P = w.pay;
  const pay = F.pay;
  let limited = 0;
  if (P.limit) {
    // Many rate limiters count the requests they turn away. Over the limit,
    // everything is refused until you slow down.
    P.over = payArr > P.limit ? Math.min(10, P.over + 1) : Math.max(0, P.over - 1);
    limited = P.over > 0 ? 1 : 0;
  }
  Object.assign(pay, {
    arr: payArr,
    done: payArr * (P.down ? 0 : 1),
    p50: P.p50 * P.slow,
    p99: P.p99 * P.slow,
    fail: P.err,
    rejShare: 0,
    dead: 0,
    limited,
  });
  pay.mean = meanOf(pay);
  Object.assign(F.redis, {
    arr: F.catalog.done,
    done: F.catalog.done,
    p50: 0.5,
    p99: 1.6,
    mean: 0.6,
    fail: 0,
    rejShare: 0,
    util: clamp(F.catalog.done / 6000),
  });

  // --- latency and failure, from the bottom up ----------------------------
  const nameless = w.coredns.up ? 0 : 1; // no DNS inside the cluster
  look(w, cr, { timeout: 200, retries: 0 }, F.redis, { refused: w.redis.up ? 0 : 1 });
  look(w, cd, spec.catalog, readDist, dbView('catalog'));
  look(w, kd, spec.checkout, writeDist, dbView('checkout'));
  look(w, jd, spec.worker, writeDist, dbView('worker'));
  look(w, kp, spec.checkout, pay, {
    refused: clamp((P.down ? 1 : 0) + limited),
    refusedWhy: P.down ? 'refused' : '429',
  });
  look(w, kq, { timeout: 1000, retries: 0 }, F.queue);

  const blend = (a, calls) => {
    const f = F[a];
    const c = cap[a];
    let p50 = f.own50;
    let tail = (f.own99 - f.own50) ** 2;
    let ok = 1 - c.err;
    const by = {};
    if (c.err > 0.001) by['bug'] = c.err;
    for (const [e, q, times = 1] of calls) {
      const a50 = adds(e, q, 0.5) * times;
      const a99 = adds(e, q, 0.99) * times;
      p50 += a50;
      tail += (a99 - a50) ** 2;
      const lose = q * (1 - (1 - e.final) ** times);
      if (lose > 0.0005) by[`${e.to}: ${e.why}`] = lose;
      ok *= 1 - lose;
    }
    f.p50 = Math.min(60000, Math.max(1, p50));
    f.p99 = Math.min(60000, p50 + Math.sqrt(tail));
    f.mean = meanOf(f);
    f.fail = clamp(1 - ok);
    f.by = by;
    f.good = ok;
    f.ok = f.done * ok;
  };
  const dnsFail = {
    dist: { p50: 1, p99: 2 },
    timeout: 5000,
    fast: 1,
    slow: 0,
    attempts: 1,
    maxTries: 1,
    final: nameless,
    why: 'no such host',
    to: 'dns',
  };
  const viaDns = nameless ? [[dnsFail, 1]] : [];
  blend('catalog', [...viaDns, [cr, 0], [cd, miss]]);
  blend('checkout', [...viaDns, ...(payNow ? [[kp, 1]] : []), [kd, 1, 2], [kq, 1]]);
  look(w, wc, spec.web, F.catalog, { err: nameless });
  look(w, wk, spec.web, F.checkout, { err: nameless });
  blend('web', [
    [wc, 1],
    [wk, share],
  ]);
  F.worker.fail = jd.final || 0;
  F.worker.p50 = 170 + kd.hold;
  F.worker.p99 = 420 + kd.hold * 3;
  F.worker.by = jd.final > 0.001 ? { [`db: ${jd.why}`]: jd.final } : {};

  // --- what the visitors got ----------------------------------------------
  const lostAt = (k) => (gate ? gate.lost[k] : 0);
  const lostAll = lostAt('get') * (1 - share) + lostAt('post') * share;
  look(w, uw, { timeout: w.users.timeout, retries: w.users.retries }, F.web, { err: lostAll });
  // Two journeys share the same web pods: looking at an event, and buying a ticket.
  const path = (calls) => {
    const p50 = F.web.own50 + calls.reduce((x, e) => x + adds(e, 1, 0.5), 0);
    const tail =
      (F.web.own99 - F.web.own50) ** 2 + calls.reduce((x, e) => x + (adds(e, 1, 0.99) - adds(e, 1, 0.5)) ** 2, 0);
    return 1 - clamp(tailOver({ p50: Math.max(1, p50), p99: p50 + Math.sqrt(tail) }, w.slo.latency));
  };
  const quickBrowse = path([wc]);
  const quickBuy = path([wc, wk]);
  const door = reached * (1 - shed) * (1 - F.web.rejShare) * (1 - F.web.dead) * (1 - cap.web.err) * (1 - wc.final);
  const retried = w.users.retries && uw.f < 1 ? (1 - uw.final) / (1 - uw.f) : 1;
  const U = w.user;
  const dull = gate ? gate.late.reduce((x, [s, m]) => x + (m > w.slo.latency ? s : 0), 0) : 0; // answered, but too late to count
  U.browse = clamp(door * quickBrowse * retried * (1 - lostAt('get')) * (1 - dull));
  U.buy = clamp(door * quickBuy * (1 - wk.final) * retried * (1 - lostAt('post')) * (1 - dull));
  const ok = U.browse * (1 - share) + U.buy * share;
  const fast = quickBrowse * (1 - share) + quickBuy * share;
  U.rps = rps;
  U.good = ok;
  U.reached = reached;
  U.p50 = F.web.p50 + 9;
  U.p99 = F.web.p99 + 14;
  if (gate && (lostAll > 0.0005 || gate.late.length)) {
    // An error page in two milliseconds is a very fast answer. It makes the median look wonderful.
    const parts = [
      [Math.max(0.001, 1 - lostAll - gate.late.reduce((x, l) => x + l[0], 0)), { p50: U.p50, p99: U.p99 }],
      [gate.quickLost, { p50: 11, p99: 16 }],
      [gate.gaveUp, { p50: 8000, p99: 8100 }],
      ...gate.late.map(([s, m]) => [s, { p50: m, p99: m * 1.3 }]),
    ].filter((x) => x[0] > 0.0004);
    U.p50 = mix(parts, 0.5);
    U.p99 = mix(parts, 0.99);
  }
  U.why = {
    tls: certOk ? 0 : 1,
    dns: w.dns.stale,
    shed,
    slow: door * (1 - fast),
    web: F.web.rejShare,
    dead: F.web.dead,
    errors: F.web.fail,
  };

  // Refill the cache with the answers that made it back in time.
  if (w.redis.up) {
    const landed = missRps * (1 - cd.final) * (w.flags.coalesce ? 3 : 1);
    // A few pages get most of the visits, so the first answers help far more than the last.
    w.redis.warm = clamp(w.redis.warm + (1 - w.redis.warm) ** 2 * Math.min(0.05, landed / 1500));
  } else w.redis.warm = 0;

  // What each machine really spent, now that everyone has been served.
  for (const n of w.nodes) {
    if (n.deadAt !== null || !n.ready) continue;
    let used = 0.05 * 3920 + n.stress;
    for (const a of APPS)
      used += cap[a].up.filter((p) => p.node === n.id).length * (cap[a].n ? (F[a].cpu * 1000) / cap[a].n : 0);
    n.cpu = clamp(used / 3920);
  }

  // An outside name has fewer dots than `ndots`, so the resolver first tries it with each
  // of the four search domains, and asks for an IPv4 and an IPv6 address every time.
  const dots = 2; // api.payments.example
  w.coredns.outside = payArr * 2 * (w.coredns.ndots > dots ? 5 : 1);
  if (!spec.web.grpc) {
    delete F.catalog.hot;
    delete F.catalog.each;
  }
  w.coredns.qps = (webArr + catArr + buyArr) * 0.1 * 2 + w.coredns.outside;

  w.dns.stale =
    w.dns.movedAt === null
      ? 0
      : t < w.dns.movedAt
        ? 0
        : clamp(Math.max(1 - (t - w.dns.movedAt) / w.dns.ttl, t - w.dns.movedAt < 3600 ? 0.02 : 0));
}

export { RELEASES };
