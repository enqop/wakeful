// What the board needs to know about one second of the world. Small enough to
// keep one for every second of a run, so a run can be scrubbed like a film.

import { APPS, drift, plan, nodeOf, specOf, podsOf } from '../../engine/index.js';

const podState = (w, p) => {
  if (p.node === null) return 'pend';
  if (p.phase === 'CrashLoopBackOff' || p.phase === 'Restarting') return 'crash';
  if (/ImagePull/.test(p.phase)) return 'pull';
  const n = nodeOf(w, p);
  if (n?.deadAt != null) return p.ready ? 'lie' : 'dead'; // still on the list, no longer there
  if (p.started === null) return 'start';
  if (w.t - p.started < specOf(w, p).startup) return p.ready ? 'lie' : 'start';
  if (p.ill === 'down' || p.ill === 'hang') return p.ready ? 'lie' : 'crash';
  return p.ready ? (p.ill ? 'ill' : 'ok') : 'start';
};

/** What the gateway is doing with its visitors: who gets how many, and what it says when it cannot. */
function gateway(w) {
  const G = w.gw;
  if (!G) return null;
  const sum = (f) => G.hit.filter(f).reduce((s, x) => s + x.rps, 0);
  const all = Math.max(
    1,
    sum(() => true),
  );
  const lost = Object.values(G.codes || {}).reduce((a, b) => a + b, 0);
  const sick = (x) => x.kind !== 'ok' && x.kind !== 'slow';
  const code = Object.entries(G.codes || {}).sort((a, b) => b[1] - a[1])[0];
  return {
    engine: G.spec.engine,
    lb: G.spec.lb,
    lost,
    code: code && code[1] > 0.002 ? code[0] : null,
    saved: sum((x) => sick(x) && x.saved) / all,
    byPod: Math.min(lost, sum((x) => sick(x) && !x.saved) / all),
    n: G.known || 0,
    split: G.spec.weight,
    next: G.spec.next,
    deal: G.hit.map((x) => [x.rps / all, x.kind === 'ok' ? 'ok' : x.kind === 'slow' ? 'slow' : 'bad']),
  };
}

export function frame(w) {
  const F = w.flow;
  const E = (a, b) => w.edges[`${a}>${b}`] || { sent: 0, f: 0, first: 0 };
  const pipe = (e) => [e.sent || 0, e.short ? 1 : e.f || 0, e.sent > 0.01 ? Math.max(0, 1 - e.first / e.sent) : 0];
  const st = new Map(w.pods.map((p) => [p.id, podState(w, p)]));
  const U = w.user;
  const enter = U.rps * U.reached * (1 - w.edge.shed / 100);
  const fr = {
    t: w.t,
    rps: U.rps,
    good: U.good,
    browse: U.browse,
    buy: U.buy,
    p50: U.p50,
    p99: U.p99,
    left: Math.max(0, 1 - w.slo.spent / w.slo.budget),
    app: {},
    nodes: [],
    pend: {},
    pipe: {},
    alerts: [],
    page: false,
  };
  for (const a of APPS) {
    const f = F[a];
    const ps = podsOf(w, a);
    fr.app[a] = {
      pods: ps.map((p) => st.get(p.id)),
      want: w.live[a].replicas,
      busy: f.busy || 0,
      cpu: f.util || 0,
      p50: f.p50,
      p99: f.p99,
      rate: f.done || 0,
      fail: 1 - (1 - (f.rejShare || 0)) * (1 - (f.fail || 0)) * (1 - (f.dead || 0)),
      q: f.q || 0,
      wait: f.wait || 0,
      tag: w.live[a].image,
    };
  }
  fr.redis = { hit: w.redis.hit, up: w.redis.up, fail: w.redis.up ? 0 : 1 };
  const dbUp = w.t >= w.db.downUntil && w.db.diskPct < 100;
  fr.db = {
    cpu: F.db.util,
    conns: w.db.conns,
    want: w.db.wantConns || 0,
    max: w.db.maxConn,
    pool: w.db.pooler,
    q: F.db.q,
    wait: F.db.wait || 0,
    up: dbUp,
    open: w.aws.db_allow_from_nodes,
    lock: !!w.db.lock,
    fail: Math.max(E('catalog', 'db').f, E('checkout', 'db').f),
  };
  fr.pay = { ms: F.pay.p50, down: w.pay.down, over: F.pay.limited || 0, fail: E('checkout', 'pay').f || 0 };
  fr.queue = { depth: w.queue.depth, age: w.queue.age, dlq: w.queue.dlq };
  fr.edge = { shed: w.edge.shed, cert: (w.cert.expiresAt - w.t) / 86400, stale: w.dns.stale };
  fr.lb = { n: podsOf(w, 'web').filter((p) => p.ready).length, dead: F.web.dead || 0 };
  fr.gw = gateway(w);
  fr.nodes = w.nodes.map((n) => ({
    name: n.name,
    az: n.az,
    cpu: n.cpu,
    disk: n.disk,
    dead: n.deadAt !== null,
    gone: n.notReady,
    up: n.ready,
    sick: n.pressure,
    off: n.cordoned,
    pods: w.pods
      .filter((p) => p.node === n.id)
      .sort((a, b) => APPS.indexOf(a.app) - APPS.indexOf(b.app))
      .map((p) => [p.app, st.get(p.id)]),
  }));
  for (const p of w.pods) if (p.node === null) fr.pend[p.app] = (fr.pend[p.app] || 0) + 1;
  fr.pipe = {
    'users>edge': [U.rps, 1 - U.reached, 0],
    'edge>lb': pipe(E('users', 'web')),
    'lb>web': pipe(E('users', 'web')),
    'web>catalog': pipe(E('web', 'catalog')),
    'web>checkout': pipe(E('web', 'checkout')),
    'catalog>redis': pipe(E('catalog', 'redis')),
    'catalog>db': pipe(E('catalog', 'db')),
    'checkout>db': pipe(E('checkout', 'db')),
    'checkout>pay': w.flags.payLater ? [0, 0, 0] : pipe(E('checkout', 'pay')),
    'checkout>queue': pipe(E('checkout', 'queue')),
    'queue>worker': [w.queue.rate || 0, 0, 0],
    'worker>db': pipe(E('worker', 'db')),
  };
  if (fr.gw) {
    const g = fr.gw;
    const own = Math.max(0, g.lost - g.byPod);
    const on = enter * (1 - own);
    fr.pipe['edge>lb'] = fr.pipe['lb>gw'] = [enter, own, 0];
    fr.pipe['gw>web'] = [on, on > 0.01 ? Math.max(g.byPod, F.web.rejShare || 0) : 0, g.saved];
  }
  if (enter < 0.01) for (const k of ['edge>lb', 'lb>web', 'lb>gw', 'gw>web']) fr.pipe[k] = [0, 0, 0];
  for (const a of Object.values(w.alerts))
    if (a.firing !== null) {
      fr.alerts.push(a.name);
      if (a.page) fr.page = true;
    }
  const head = w.git.commits.at(-1);
  fr.git = { msg: head.msg, by: head.author, t: head.t, ahead: w.git.unpushed };
  fr.argo = APPS.map((a) => [
    a,
    w.argo[a].auto ? (w.rollout[a].canary?.aborted ? 'aborted' : drift(w, a).length ? 'differs' : 'same') : 'off',
    w.rollout[a].canary && !w.rollout[a].canary.aborted ? 'canary' : '',
  ]);
  fr.tf = plan(w).length;
  fr.busy = w.tfOps.length;
  return fr;
}

export const moodOf = (f) => (f.page ? 'page' : f.alerts.length || f.good < 0.99 ? 'watch' : 'calm');
