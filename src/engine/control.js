// Everything that watches or changes the system from outside the request
// path: Argo CD, Terraform, cert-manager, Prometheus alerts and the SLO.

import { clamp } from './math.js';
import { APPS, DB_CLASSES, TEMPLATE_KEYS, note } from './world.js';
import { newDoor, shown, DOOR_LABEL } from './door.js';
import { newRevision, podsOf, crash, nodeOf } from './cluster.js';

export const LABEL = {
  image: 'image.tag',
  replicas: 'replicas',
  cpuRequest: 'resources.requests.cpu',
  cpuLimit: 'resources.limits.cpu',
  memRequest: 'resources.requests.memory',
  memLimit: 'resources.limits.memory',
  workers: 'env.WORKERS',
  queueMax: 'env.MAX_QUEUE',
  pool: 'env.DB_POOL_SIZE',
  timeout: 'env.UPSTREAM_TIMEOUT_MS',
  retries: 'env.UPSTREAM_RETRIES',
  backoff: 'env.RETRY_BACKOFF',
  retryBudget: 'env.RETRY_BUDGET_PERCENT',
  breaker: 'env.CIRCUIT_BREAKER',
  readiness: 'probes.readiness',
  liveness: 'probes.liveness',
  startup: 'probes.startupSeconds',
  hpaMin: 'autoscaling.minReplicas',
  hpaMax: 'autoscaling.maxReplicas',
  hpaTarget: 'autoscaling.targetCPUPercent',
  preStop: 'lifecycle.preStopSleepSeconds',
  grpc: 'env.CATALOG_GRPC',
  canary: 'rollout.canary',
  spread: 'topologySpread',
  logLevel: 'env.LOG_LEVEL',
  pinReplicas: 'chart.alwaysSetReplicas',
};

/** Fields where the cluster differs from the commit Argo CD is meant to be running. */
export function drift(w, a, commit = w.git.commits[w.argo[a].target]) {
  const want = commit.apps[a];
  const have = w.live[a];
  const out = [];
  for (const k of Object.keys(want)) {
    if (k === 'replicas' && want.hpaMax && !want.pinReplicas) continue; // the autoscaler owns this field
    if (want[k] !== have[k]) out.push({ key: k, want: want[k], have: have[k] });
  }
  return out;
}

export function setLive(w, a, patch) {
  const before = { ...w.live[a] };
  Object.assign(w.live[a], patch);
  if (TEMPLATE_KEYS.some((k) => before[k] !== w.live[a][k])) newRevision(w, a);
}

export function syncApp(w, a, commit = w.git.commits[w.argo[a].target]) {
  const d = drift(w, a, commit);
  w.argo[a].synced = commit.n;
  if (!d.length) return d;
  setLive(w, a, Object.fromEntries(d.map((x) => [x.key, x.want])));
  note(
    w,
    'Normal',
    'OperationCompleted',
    `application/${a}`,
    `Synced to ${commit.sha}: ${d.map((x) => `${LABEL[x.key]} ${x.have} -> ${x.want}`).join(', ')}`,
  );
  return d;
}

export function stepControl(w) {
  const head = w.git.commits.length - 1 - w.git.unpushed;
  for (const a of APPS) {
    const g = w.argo[a];
    if (g.target < head) {
      // A webhook tells Argo CD about the push; rendering and comparing takes a few seconds.
      g.syncAt ??= w.t + 6;
      if (w.t >= g.syncAt) {
        g.target = head;
        g.syncAt = null;
        g.fresh = true;
      }
    }
    if (g.auto && g.fresh) {
      g.fresh = false;
      syncApp(w, a);
      w.driftSince = null;
    }
    if (g.auto && g.selfHeal) {
      const d = drift(w, a);
      if (!d.length || w.rollout[a].canary?.aborted) g.driftAt = null;
      else {
        g.driftAt ??= w.t;
        if (w.t - g.driftAt >= 5) {
          setLive(w, a, Object.fromEntries(d.map((x) => [x.key, x.want])));
          g.driftAt = null;
          g.heals = (g.heals || 0) + 1;
          note(
            w,
            'Normal',
            'SelfHeal',
            `application/${a}`,
            `Live state did not match git. Restored ${d.map((x) => `${LABEL[x.key]} ${x.have} -> ${x.want}`).join(', ')}`,
          );
        }
      }
    }
  }

  // The gateway's own chart is synced the same way.
  const door = w.git.commits[head].door;
  const now = w.gw?.spec || null;
  const same = JSON.stringify(door) === JSON.stringify(now);
  if (same) w.doorAt = null;
  else {
    w.doorAt ??= w.t + 6;
    if (w.t >= w.doorAt) {
      const d =
        door && now
          ? Object.keys({ ...door, ...now })
              .filter((k) => door[k] !== now[k])
              .map((k) => `${DOOR_LABEL[k] || k} ${shown(now, k)} -> ${shown(door, k)}`)
          : ['installed'];
      if (!door) w.gw = null;
      else if (!w.gw) w.gw = newDoor(door);
      else {
        w.gw.spec = { ...door };
        w.gw.out = {};
      }
      w.doorAt = null;
      note(
        w,
        'Normal',
        'OperationCompleted',
        'application/gateway',
        `Synced to ${w.git.commits[head].sha}: ${d.join(', ')}`,
      );
    }
  }

  for (const op of w.tfOps.filter((o) => w.t >= o.at)) {
    finishInfra(w, op.key, op.val);
    w.tfOps.splice(w.tfOps.indexOf(op), 1);
  }

  // Poison messages: a worker takes one, dies, and the message comes back.
  const Q = w.queue;
  for (const m of Q.poison.slice()) {
    if (w.t < m.at) continue;
    const limit = w.aws.queue_max_receive_count;
    if (limit && m.seen >= limit) {
      Q.poison.splice(Q.poison.indexOf(m), 1);
      Q.dlq++;
      note(
        w,
        'Warning',
        'MovedToDLQ',
        'queue/emails',
        `Message ${m.id} received ${m.seen} times, moved to dead-letter queue`,
      );
      continue;
    }
    const p = podsOf(w, 'worker').find((x) => x.ready && x.started !== null && nodeOf(w, x)?.deadAt === null);
    if (!p) continue;
    m.seen++;
    m.at = w.t + 30;
    crash(w, p, 'Error', `panic: runtime error: index out of range [0] with length 0 (message ${m.id})`);
  }

  if (w.cert.renewing !== null && w.t >= w.cert.renewing) {
    w.cert.renewing = null;
    if (w.cert.solverOk) {
      w.cert.expiresAt = w.t + 90 * 86400;
      note(w, 'Normal', 'Issued', 'certificate/nightjar-example', 'The certificate has been successfully issued');
    } else
      note(
        w,
        'Warning',
        'Failed',
        'challenge/nightjar-example',
        'DNS-01 challenge failed: AccessDenied: not authorized to perform route53:ChangeResourceRecordSets',
      );
  }
  if (w.db.lock) {
    const l = w.db.lock;
    if (l.until && w.t >= l.until) w.db.lock = null;
  }
  if (w.db.heavy?.until && w.t >= w.db.heavy.until) w.db.heavy = null;
}

const SLOW_KEYS = {
  db_instance_class: 45,
  db_max_connections: 5,
  db_allow_from_nodes: 3,
  node_count: 2,
  node_max: 2,
  node_autoscaling: 2,
  queue_max_receive_count: 2,
  dns_ttl: 2,
};
export const TF_ADDR = {
  db_instance_class: 'aws_db_instance.main',
  db_max_connections: 'aws_db_parameter_group.main',
  db_allow_from_nodes: 'aws_vpc_security_group_ingress_rule.db_from_nodes',
  node_count: 'aws_eks_node_group.main',
  node_max: 'aws_eks_node_group.main',
  node_autoscaling: 'aws_eks_node_group.main',
  queue_max_receive_count: 'aws_sqs_queue.emails',
  dns_ttl: 'aws_route53_record.www',
};
export const plan = (w) =>
  Object.keys(w.git.work.infra)
    .filter((k) => w.git.work.infra[k] !== w.aws[k])
    .map((k) => ({ key: k, from: w.aws[k], to: w.git.work.infra[k], addr: TF_ADDR[k] }));

export function applyInfra(w, who = 'you') {
  const p = plan(w);
  for (const c of p)
    if (!w.tfOps.some((o) => o.key === c.key)) w.tfOps.push({ key: c.key, val: c.to, at: w.t + SLOW_KEYS[c.key] });
  if (p.length) trail(w, who, 'terraform', p.map((c) => `${c.addr}: ${c.key} ${c.from} -> ${c.to}`).join('; '));
  return p;
}
/** A restart ends every session: locks, forgotten transactions and long reports included. */
export function restartDb(w) {
  w.db.lock = null;
  w.db.heavy = null;
  w.flow.db.q = 0;
}

export function trail(w, who, via, what) {
  w.trail.push({ t: w.t, who, via, what });
}

export function finishInfra(w, key, val) {
  w.aws[key] = val;
  if (key === 'db_max_connections' || key === 'db_instance_class') restartDb(w);
  if (key === 'db_max_connections') {
    w.db.maxConn = val;
    w.db.downUntil = w.t + 25;
    note(w, 'Normal', 'RDSReboot', 'db/nightjar', 'Rebooting to apply static parameter max_connections');
  }
  if (key === 'db_instance_class') {
    w.db.downUntil = w.t + 60;
    note(
      w,
      'Normal',
      'RDSFailover',
      'db/nightjar',
      `Multi-AZ failover to resized standby (${val}, ${DB_CLASSES[val].vcpu} vCPU)`,
    );
  }
  if (key === 'dns_ttl') w.dns.ttl = val;
}

// --- alerts -----------------------------------------------------------------

export const RULES = [
  {
    name: 'ErrorBudgetBurn',
    page: true,
    for: 30,
    test: (w) => burn(w, 60) > 14.4 && burn(w, 300) > 14.4 * 0.5,
    say: (w) =>
      `Spending the monthly error budget ${fmtX(burn(w, 60))} too fast. ${pct(1 - avg(w, 'good', 60))} of requests are bad.`,
  },
  {
    name: 'HighLatencyP99',
    for: 60,
    test: (w) => avg(w, 'user.p99', 60) > 1000,
    say: (w) => `p99 is ${(avg(w, 'user.p99', 60) / 1000).toFixed(1)} s, objective is under 1 s.`,
  },
  {
    name: 'DatabaseCPUHigh',
    for: 60,
    test: (w) => w.flow.db.util > 0.85,
    say: (w) => `nightjar-db CPU at ${pct(w.flow.db.util)}.`,
  },
  {
    name: 'DatabaseConnectionsHigh',
    for: 30,
    test: (w) => !w.db.pooler && w.db.wantConns > w.db.maxConn * 0.85,
    say: (w) => `${w.db.conns} of ${w.db.maxConn} connections in use.`,
  },
  {
    name: 'CheckoutErrors',
    for: 30,
    test: (w) => w.flow.checkout.fail > 0.05,
    say: (w) => `${pct(w.flow.checkout.fail)} of checkout requests fail.`,
  },
  {
    name: 'QueueOldestMessageAge',
    for: 60,
    test: (w) => w.queue.age > 300,
    say: (w) => `Oldest email has waited ${Math.round(w.queue.age / 60)} min.`,
  },
  {
    name: 'KubePodCrashLooping',
    for: 20,
    test: (w) => w.pods.some((p) => p.phase === 'CrashLoopBackOff'),
    say: (w) =>
      `${w.pods.filter((p) => p.phase === 'CrashLoopBackOff').length} pod(s) in CrashLoopBackOff: ${[...new Set(w.pods.filter((p) => p.phase === 'CrashLoopBackOff').map((p) => p.app))].join(', ')}.`,
  },
  {
    name: 'KubePodPending',
    for: 60,
    test: (w) => w.pods.some((p) => p.node === null),
    say: (w) => `${w.pods.filter((p) => p.node === null).length} pod(s) cannot be scheduled.`,
  },
  {
    name: 'KubeNodeNotReady',
    for: 10,
    test: (w) => w.nodes.some((n) => n.notReady),
    say: (w) =>
      `${w.nodes
        .filter((n) => n.notReady)
        .map((n) => n.name)
        .join(', ')} stopped reporting.`,
  },
  {
    name: 'NodeDiskFilling',
    for: 30,
    test: (w) => w.nodes.some((n) => n.disk > 80 && n.deadAt === null),
    say: (w) =>
      `Disk above 80% on ${w.nodes
        .filter((n) => n.disk > 80)
        .map((n) => n.name)
        .join(', ')}.`,
  },
  {
    name: 'CertificateExpiresSoon',
    for: 0,
    from: (w) => w.cert.expiresAt - 14 * 86400, // long before this story began
    test: (w) => w.cert.expiresAt - w.t < 14 * 86400,
    say: (w) => {
      const d = (w.cert.expiresAt - w.t) / 86400;
      return d < 0
        ? 'nightjar.example certificate has expired.'
        : `nightjar.example certificate expires in ${d < 1 ? `${Math.round(d * 24)} h` : `${Math.round(d)} days`}.`;
    },
  },
];
const pct = (x) => `${(x * 100).toFixed(x < 0.0995 && x > 0 ? 1 : 0)}%`;
const fmtX = (x) => `${x >= 10 ? Math.round(x) : x.toFixed(1)}x`;

export function avg(w, key, secs) {
  const s = w.series[key];
  if (!s?.length) return key === 'good' ? 1 : 0;
  const n = Math.min(secs, s.length);
  let x = 0;
  for (let i = s.length - n; i < s.length; i++) x += s[i];
  return x / n;
}
/** 1 means spending the budget exactly on schedule; 14.4 empties a 30-day budget in about two days. */
export const burn = (w, secs) => (1 - avg(w, 'good', secs)) / (1 - w.slo.target);

export function stepWatch(w) {
  const bad = 1 - w.user.good;
  // Losing one request in a thousand is what "on budget" means, so an idle system spends a little too.
  w.slo.spent += bad;
  w.slo.spentHere += w.t >= 0 ? bad : 0;
  for (const r of RULES) {
    const on = w.t > -30 && r.test(w);
    const a = w.alerts[r.name];
    if (on) {
      if (!a)
        w.alerts[r.name] = {
          name: r.name,
          page: !!r.page,
          since: w.t,
          firing: r.for === 0 ? Math.min(w.t, r.from?.(w) ?? w.t) : null,
          say: r.say(w),
          clear: 0,
        };
      else {
        a.say = r.say(w);
        a.clear = 0;
        if (a.firing === null && w.t - a.since >= r.for) {
          a.firing = w.t;
          w.done.push({ t: w.t, kind: 'alert', name: r.name, page: !!r.page, say: a.say });
        }
      }
    } else if (a) {
      a.clear++;
      if (a.firing === null || a.clear > 30) {
        if (a.firing !== null) w.done.push({ t: w.t, kind: 'resolved', name: r.name });
        delete w.alerts[r.name];
      }
    }
  }
}

export function record(w) {
  const S = w.series;
  const F = w.flow;
  const put = (k, v) => {
    (S[k] ??= []).push(Math.round(v * 1e4) / 1e4);
  };
  const U = w.user;
  put('rps', U.rps);
  put('good', U.good);
  put('bad', 1 - U.good);
  put('browse', U.browse);
  put('buy', U.buy);
  put('user.p50', U.p50);
  put('user.p99', U.p99);
  for (const a of ['web', 'catalog', 'checkout', 'worker', 'db']) {
    const f = F[a];
    put(`${a}.arr`, f.arr);
    put(`${a}.done`, f.done);
    put(`${a}.q`, f.q);
    put(`${a}.p50`, f.p50);
    put(`${a}.p99`, f.p99);
    put(`${a}.util`, f.util);
    put(`${a}.fail`, clamp(1 - (1 - (f.rejShare || 0)) * (1 - (f.fail || 0)) * (1 - (f.dead || 0))));
    if (a !== 'db') {
      put(`${a}.busy`, f.busy);
      put(`${a}.n`, f.n || 0);
      put(`${a}.pods`, podsOf(w, a).length);
      put(`${a}.thr`, f.thr || 0);
      put(`${a}.mem`, Math.max(0, ...podsOf(w, a).map((p) => p.mem)));
      put(`${a}.replicas`, w.live[a].replicas);
    }
  }
  put('db.conns', w.db.conns);
  put('db.want', w.db.wantConns);
  put('db.active', F.db.active || 0);
  put('redis.hit', w.redis.hit);
  put('pay.arr', F.pay.arr);
  put('pay.first', w.edges['checkout>pay']?.first || 0);
  put('pay.fail', w.edges['checkout>pay']?.f || 0);
  put('queue.depth', w.queue.depth);
  put('queue.age', w.queue.age);
  put('queue.rate', w.queue.rate || 0);
  put('nodes', w.nodes.filter((n) => n.ready && n.deadAt === null).length);
  put('disk', Math.max(...w.nodes.map((n) => n.disk)));
  for (const z of ['a', 'b', 'c']) {
    const n = w.nodes.find((x) => x.az === z && x.deadAt === null);
    put(`disk.${z}`, n ? n.disk : 0);
    put(`cpu.${z}`, n ? n.cpu : 0);
  }
  put('pending', w.pods.filter((p) => p.node === null).length);
  put(
    'restarts',
    w.pods.reduce((s, p) => s + p.restarts, 0),
  );
  put(
    'db.asked',
    (w.edges['catalog>db']?.sent || 0) + (w.edges['checkout>db']?.sent || 0) + (w.edges['worker>db']?.sent || 0),
  );
  put('spent', w.slo.spentHere);
  put('stale', w.dns.stale);
  put('dns.outside', w.coredns.outside || 0);
  if (w.gw) for (const c of ['404', '500', '502', '503', '504', 'none']) put(`gw.${c}`, w.gw.codes?.[c] || 0);
  if (w.gw) {
    put(
      'gw.lost',
      Object.values(w.gw.codes || {}).reduce((x, y) => x + y, 0),
    );
    put('gw.worst', w.gw.worst || 0);
    put('gw.errors', w.gw.lostRps || 0);
    w.gw.count = (w.gw.count || 0) + (w.t >= 0 ? w.gw.lostRps || 0 : 0);
    put('gw.count', w.gw.count);
  }
  put('catalog.hot', F.catalog.hot ?? F.catalog.util);
}
