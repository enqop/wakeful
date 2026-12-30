// The world: one plain, serialisable object holding everything that is true
// about Nightjar's production system at one instant.

import { noise } from './math.js';

export const APPS = ['web', 'catalog', 'checkout', 'worker'];

/** Instance classes, trimmed to what the simulation uses. */
export const DB_CLASSES = {
  'db.r7g.large': { vcpu: 2, mem: 16, dollars: 215 },
  'db.r7g.xlarge': { vcpu: 4, mem: 32, dollars: 430 },
  'db.r7g.2xlarge': { vcpu: 8, mem: 64, dollars: 860 },
  'db.r7g.4xlarge': { vcpu: 16, mem: 128, dollars: 1720 },
};
export const NODE = { type: 'm7i.xlarge', cpu: 4000, allocCpu: 3920, mem: 16384, allocMem: 14900, dollars: 147 };
export const AZS = ['a', 'b', 'c'];

/**
 * What each release of each app costs to run. `queries` is how many extra
 * database queries one cache miss turns into; `err` is the share of requests
 * the code itself gets wrong; `leak` is MiB of memory lost per minute.
 */
export const RELEASES = {
  web: {
    '7.1.0': { cpuMs: 6 },
    '7.1.3': { cpuMs: 6, err: 0.01, note: 'Lazy-load the seat map.' },
    '7.1.4': { cpuMs: 6, note: 'Copy changes on the event page.' },
    '7.1.5': { cpuMs: 6, note: 'Smaller images.' },
    '7.1.6': { cpuMs: 6, note: 'New footer.' },
    '7.1.7': { cpuMs: 6, note: 'Fix a typo in the footer.' },
    '7.2.0': { cpuMs: 6, err: 0.3, note: 'New checkout button. Throws on events without a venue map.' },
  },
  catalog: {
    '4.2.0': { cpuMs: 5 },
    '4.3.0': { cpuMs: 6, queries: 40, note: 'Show seat availability on the event page.' },
    '4.4.0': { cpuMs: 5, leak: 90, note: 'Keep recently viewed events in memory.' },
    '4.5.0': { cpuMs: 24, note: 'Render descriptions as Markdown on the server.' },
  },
  checkout: {
    '2.8.1': { cpuMs: 12 },
    '2.9.0': { cpuMs: 12, err: 0.35, note: 'Round prices in the currency of the buyer.' },
    '2.9.1': { cpuMs: 12, crash: true, note: 'Read the payments key from the new secret.' },
  },
  worker: { '1.4.0': { cpuMs: 20 } },
};

const app = (o) => ({
  image: '',
  replicas: 2,
  cpuRequest: 500,
  cpuLimit: 1000, // millicores
  memRequest: 256,
  memLimit: 512, // MiB
  workers: 32, // requests one pod works on at once
  queueMax: 100, // requests one pod lets wait
  pool: 0, // database connections one pod keeps open
  timeout: 2000, // ms before giving up on a dependency
  retries: 1,
  backoff: false,
  retryBudget: 0, // budget: max extra load from retries, as % of first tries
  breaker: false,
  readiness: 'self', // none | self | deep
  liveness: 'self', // none | self | shared | deep
  startup: 12, // seconds from container start to able to serve
  hpaMin: 0,
  hpaMax: 0,
  hpaTarget: 70, // hpaMax 0 means no autoscaler
  canary: false,
  spread: true,
  logLevel: 'info',
  preStop: 0, // seconds a pod keeps answering after it was told to stop
  grpc: false, // web only: keep one connection to catalog and send everything down it
  pinReplicas: false, // the chart writes `replicas` even when an autoscaler owns it
  ...o,
});

export const defaultValues = () => ({
  web: app({ image: '7.1.0', replicas: 6 }),
  catalog: app({ image: '4.2.0', replicas: 6, pool: 10, timeout: 1000 }),
  checkout: app({ image: '2.8.1', replicas: 4, pool: 10, workers: 16, timeout: 1500, retries: 2 }),
  worker: app({ image: '1.4.0', replicas: 3, pool: 5, workers: 8, cpuRequest: 250, timeout: 5000, retries: 0 }),
});

export const defaultInfra = () => ({
  db_instance_class: 'db.r7g.large',
  db_max_connections: 200,
  db_allow_from_nodes: true,
  node_count: 3,
  node_max: 6,
  node_autoscaling: false,
  queue_max_receive_count: 5,
  dns_ttl: 60,
});

/** Changing one of these replaces pods. Changing the others does not. */
export const TEMPLATE_KEYS = [
  'image',
  'cpuRequest',
  'cpuLimit',
  'memRequest',
  'memLimit',
  'workers',
  'queueMax',
  'pool',
  'timeout',
  'retries',
  'backoff',
  'retryBudget',
  'breaker',
  'readiness',
  'liveness',
  'startup',
  'logLevel',
  'spread',
  'preStop',
  'grpc',
];

const flow = () => ({
  arr: 0,
  first: 0,
  done: 0,
  ok: 0,
  q: 0,
  conc: 0,
  busy: 0,
  util: 0,
  thr: 0,
  cpu: 0,
  mu: 0,
  rej: 0,
  err: 0,
  dead: 0,
  p50: 5,
  p99: 12,
  mean: 6,
  by: {},
  fail: 0,
});

export function createWorld({ seed = 7, warm = 90 } = {}) {
  const w = {
    seed,
    t: -warm,
    warm,
    uid: 0,
    users: { rps: 300, checkoutShare: 0.1, retries: 0, timeout: 8000, surges: [], paths: null },
    edge: { shed: 0, assets: 450 },
    dns: { ttl: 60, movedAt: null, stale: 0 },
    cert: { expiresAt: 61 * 86400, renewing: null, solverOk: true },
    flags: { coalesce: false, payLater: false },
    git: {
      head: null,
      commits: [],
      work: { apps: defaultValues(), infra: defaultInfra(), door: null },
      staged: [],
      unpushed: 0,
    },
    live: defaultValues(),
    argo: {},
    rollout: {},
    pods: [],
    nodes: [],
    aws: { ...defaultInfra() },
    tfOps: [],
    trail: [],
    lostAz: null,
    db: {
      maxConn: 200,
      slow: 1,
      pooler: false,
      lock: null,
      diskPct: 41,
      downUntil: -1e9,
      conns: 0,
      active: 0,
      heavy: null,
    },
    gw: null,
    services: {}, // the gateway in the cluster, if there is one, and the Services besides our own
    redis: { warm: 1, max: 0.92, up: true, hit: 0.92 },
    pay: { p50: 180, p99: 420, err: 0.001, limit: 0, slow: 1, down: false, over: 0 },
    queue: { depth: 0, age: 0, poison: [], dlq: 0, sent: 0 },
    coredns: { ndots: 5, qps: 0, up: true },
    flow: Object.fromEntries(
      ['web', 'catalog', 'checkout', 'worker', 'redis', 'db', 'pay', 'queue'].map((k) => [k, flow()]),
    ),
    edges: {},
    user: { rps: 0, good: 1, p50: 40, p99: 120, browse: 1, buy: 1, reached: 1, why: {} },
    slo: { target: 0.999, latency: 1000, budget: 0.001 * 30 * 86400, spent: 0.22 * 0.001 * 30 * 86400, spentHere: 0 },
    alerts: {},
    events: [],
    done: [],
    series: { t0: -warm },
    bad: [],
  };
  for (const a of APPS) {
    w.argo[a] = { auto: true, selfHeal: true, synced: 0, target: 0, syncAt: null, checkedAt: 0 };
    w.rollout[a] = {
      rev: 1,
      history: [{ rev: 1, t: -86400 * 3, spec: { ...w.live[a] } }],
      canary: null,
      lowUtilSince: null,
      hpaAt: 0,
      recs: [],
    };
  }
  commit(w, 'ravi', 'Weekly dependency bump', -86400 * 3 - 4000, []);
  AZS.forEach((az, i) => addNode(w, az, -86400 * (11 - i * 3)));
  return w;
}

export function sha(w, name) {
  let s = '';
  for (let i = 0; i < 7; i++) s += '0123456789abcdef'[Math.floor(noise(w.seed, name + i, i) * 16)];
  return s;
}

/** Record a commit of the current working copy. It reaches the cluster only once pushed. */
export function commit(w, author, msg, t = w.t, files = w.git.staged) {
  const c = {
    n: w.git.commits.length,
    sha: sha(w, `${msg}/${w.git.commits.length}`),
    author,
    msg,
    t,
    files,
    apps: structuredClone(w.git.work.apps),
    infra: { ...w.git.work.infra },
    door: w.git.work.door && { ...w.git.work.door },
  };
  w.git.commits.push(c);
  w.git.staged = [];
  return c;
}

export function addNode(w, az, born = w.t) {
  const id = ++w.uid;
  const n = {
    id,
    az,
    name: `ip-10-0-${AZS.indexOf(az) + 1}-${20 + Math.floor(noise(w.seed, 'node', id) * 200)}`,
    born,
    ready: born < 0,
    deadAt: null,
    notReady: false,
    cordoned: false,
    disk: 38 + noise(w.seed, 'disk', id) * 8,
    pressure: false,
    cpu: 0,
    stress: 0,
  };
  w.nodes.push(n);
  return n;
}

export function note(w, kind, reason, obj, msg) {
  const last = w.events[w.events.length - 1];
  if (last && last.reason === reason && last.obj === obj && w.t - last.t < 20) {
    last.n++;
    last.t = w.t;
    return;
  }
  w.events.push({ t: w.t, kind, reason, obj, msg, n: 1 });
  if (w.events.length > 500) w.events.shift();
}
