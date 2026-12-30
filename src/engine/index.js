// The front door: build a world, change it, move it forward, or run a whole
// scenario from its list of actions.

import { createWorld, commit, note, APPS, defaultValues, defaultInfra } from './world.js';
import { bootstrap, stepCluster, newRevision, podsOf, removePod, crash } from './cluster.js';
import { stepFlow } from './flow.js';
import {
  stepControl,
  stepWatch,
  record,
  setLive,
  syncApp,
  applyInfra,
  finishInfra,
  restartDb,
  trail,
} from './control.js';

import { newDoor, PROXIES } from './door.js';

export * from './world.js';
export { PROXIES, DOOR_LABEL, shown, newDoor, rulesOf, parseRule, resolve, shares } from './door.js';
export { podsOf, nodeOf, specOf, traits, requested, capacity, GRACE } from './cluster.js';
export { drift, plan, LABEL, TF_ADDR, avg, burn, RULES } from './control.js';

const setPath = (o, path, val) => {
  const ks = path.split('.');
  const last = ks.pop();
  const at = ks.reduce((x, k) => x[k], o);
  at[last] = val;
};

/**
 * Every change to the world goes through here, whether it came from the
 * learner's terminal, a slider, or the scenario itself. That is what lets a
 * run be replayed, or replayed differently.
 */
const DO = {
  // git
  edit(w, { file, key, val }) {
    const f = file === 'infra' ? w.git.work.infra : file === 'gateway' ? w.git.work.door : w.git.work.apps[file];
    if (val === '' && key.startsWith('route.')) delete f[key];
    else f[key] = val;
    w.git.staged.push(`${file}:${key}`);
  },
  commit(w, { msg, author = 'you' }) {
    commit(w, author, msg);
    w.git.unpushed++;
  },
  push(w) {
    w.git.unpushed = 0;
  },
  revert(w, { n }) {
    const c = w.git.commits[n];
    const p = w.git.commits[n - 1];
    for (const a of APPS)
      for (const k of Object.keys(c.apps[a])) if (c.apps[a][k] !== p.apps[a][k]) w.git.work.apps[a][k] = p.apps[a][k];
    for (const k of Object.keys(c.infra)) if (c.infra[k] !== p.infra[k]) w.git.work.infra[k] = p.infra[k];
    if (JSON.stringify(c.door) !== JSON.stringify(p.door)) w.git.work.door = p.door && { ...p.door };
    commit(w, 'you', `Revert "${c.msg}"`);
    w.git.unpushed++;
  },
  /** Someone else merges a change. */
  merge(w, { author, msg, apps = {}, infra = {}, door = null, apply = false }) {
    if (door) w.git.work.door = { ...(door.engine ? newDoor(PROXIES[door.engine]).spec : w.git.work.door), ...door };
    if (door)
      for (const k in w.git.work.door)
        if (w.git.work.door[k] === '' || w.git.work.door[k] === null) delete w.git.work.door[k];
    for (const a in apps) Object.assign(w.git.work.apps[a], apps[a]);
    Object.assign(w.git.work.infra, infra);
    commit(w, author, msg, w.t, [
      ...Object.keys(apps),
      ...(Object.keys(infra).length ? ['infra'] : []),
      ...(door ? ['gateway'] : []),
    ]);
    if (apply) applyInfra(w, author);
  },
  // kubernetes
  set(w, { app, patch }) {
    setLive(w, app, patch);
  },
  /** In-place resize: change CPU limits on running pods without replacing them. */
  resize(w, { app, patch }) {
    for (const o of [w.live[app], ...w.rollout[app].history.map((h) => h.spec)]) Object.assign(o, patch);
  },
  undo(w, { app, rev }) {
    const ro = w.rollout[app];
    const h = rev ? ro.history.find((x) => x.rev === rev) : ro.history.filter((x) => x.rev !== ro.rev).at(-1);
    if (h) {
      const { replicas, ...spec } = h.spec;
      setLive(w, app, spec);
    }
  },
  restart(w, { app }) {
    newRevision(w, app);
  },
  deletePod(w, { name }) {
    const p = w.pods.find((x) => x.name === name);
    if (p) removePod(w, p);
  },
  cordon(w, { node, on = true }) {
    const n = w.nodes.find((x) => x.name === node);
    if (n) n.cordoned = on;
  },
  drain(w, { node }) {
    const n = w.nodes.find((x) => x.name === node);
    if (n) {
      n.cordoned = true;
      for (const p of w.pods.filter((x) => x.node === n.id)) removePod(w, p);
    }
  },
  argo(w, { app, op }) {
    const g = w.argo[app];
    if (op === 'off') g.auto = false;
    if (op === 'on') {
      g.auto = true;
      g.fresh = true;
    }
    if (op === 'sync') {
      w.rollout[app].canary = null;
      syncApp(w, app);
    }
    if (op === 'selfheal-off') g.selfHeal = false;
    if (op === 'selfheal-on') g.selfHeal = true;
  },
  // aws
  tf(w, { who }) {
    applyInfra(w, who);
  },
  aws(w, { key, val, who = 'you' }) {
    trail(w, who, 'console', `${key} ${w.aws[key]} -> ${val}`);
    finishInfra(w, key, val);
  },
  shed(w, { pct }) {
    w.edge.shed = pct;
  },
  flag(w, { name, on }) {
    w.flags[name] = on;
  },
  // data
  pooler(w, { on }) {
    w.db.pooler = on;
  },
  reboot(w) {
    w.db.downUntil = w.t + 25;
    restartDb(w);
  },
  killQuery(w, { which }) {
    if (which === 'heavy') w.db.heavy = null;
    if (w.db.lock && (which === 'holder' || which === 'waiter')) w.db.lock = null;
    w.flow.db.q *= 0.5;
  },
  flush(w) {
    w.redis.warm = 0;
  },
  purge(w) {
    w.queue.depth = 0;
    w.queue.poison = [];
  },
  dropPoison(w) {
    w.queue.dlq += w.queue.poison.length;
    w.queue.poison = [];
  },
  cleanDisk(w, { node }) {
    const n = w.nodes.find((x) => x.name === node);
    if (n) n.disk = Math.min(n.disk, 44);
  },
  renew(w) {
    w.cert.renewing = w.t + 12;
  },
  fixSolver(w) {
    w.cert.solverOk = true;
  },
  // things that happen to you
  users(w, p) {
    Object.assign(w.users, p);
  },
  surge(w, { x, dur, ramp }) {
    w.users.surges.push({ at: w.t, x, dur, ramp });
  },
  killNode(w, { az, i = 0 }) {
    const n = az ? w.nodes.find((x) => x.az === az && x.deadAt === null) : w.nodes.filter((x) => x.deadAt === null)[i];
    if (n) {
      n.deadAt = w.t;
    }
  },
  loseAz(w, { az }) {
    w.lostAz = az;
    for (const n of w.nodes) if (n.az === az && n.deadAt === null) n.deadAt = w.t;
  },
  healAz(w) {
    w.lostAz = null;
  },
  rebalance(w) {
    w.rebalance = true;
  },
  pay(w, p) {
    Object.assign(w.pay, p);
  },
  stress(w, { i = 0, cpu }) {
    w.nodes[i].stress = cpu;
  },
  poison(w, { n = 3 }) {
    for (let i = 0; i < n; i++) w.queue.poison.push({ id: `m-${7200 + i * 13}`, seen: 0, at: w.t + i * 2 });
  },
  lock(w, p) {
    w.db.lock = { since: w.t, waiting: 0, ...p };
  },
  heavy(w, p) {
    w.db.heavy = p;
  },
  dns(w, { ttl }) {
    if (ttl) w.dns.ttl = ttl;
    w.dns.movedAt = w.t;
  },
  patch(w, { path, val }) {
    setPath(w, path, val);
  },
  /** Set values as if they had always been that way: git, cluster and pods agree. */
  config(w, { apps = {}, infra = {}, door = null }) {
    if (door) {
      w.gw = newDoor({ ...PROXIES[door.engine], ...door });
      w.git.work.door = { ...w.gw.spec };
      for (const c of w.git.commits) c.door = { ...w.gw.spec };
    }
    for (const a in apps) {
      for (const o of [
        w.live[a],
        w.git.work.apps[a],
        ...w.git.commits.map((c) => c.apps[a]),
        ...w.rollout[a].history.map((h) => h.spec),
      ])
        Object.assign(o, apps[a]);
    }
    for (const o of [w.aws, w.git.work.infra, ...w.git.commits.map((c) => c.infra)]) Object.assign(o, infra);
    if (infra.db_max_connections) w.db.maxConn = infra.db_max_connections;
    if (infra.dns_ttl) w.dns.ttl = infra.dns_ttl;
  },
  /** Put a gateway in front of web, or take it away, as if it had always been so. */
  door(w, { do: _do, at: _at, line: _line, engine, ...more }) {
    const d = engine ? newDoor({ ...PROXIES[engine], ...more }).spec : null;
    w.gw = d && newDoor(d);
    w.git.work.door = d && { ...d };
    for (const c of w.git.commits) c.door = d && { ...d };
    w.doorAt = null;
  },
  /** One pod goes wrong on its own: down | hang | fail | slow | reset. */
  ill(w, { app = 'web', kind, i = 0, all = false, slowMs }) {
    const ps = podsOf(w, app).filter((x) => x.ready);
    for (const p of all ? ps : ps.slice(i, i + 1)) {
      p.ill = kind;
      if (slowMs) p.slowMs = slowMs;
    }
  },
  well(w, { app = 'web' }) {
    for (const p of podsOf(w, app)) delete p.ill;
  },
  service(w, { name, ready = true, err = 0, gone = false }) {
    if (gone) delete w.services[name];
    else w.services[name] = { ready, err };
  },
  crashPod(w, { app }) {
    const p = podsOf(w, app).find((x) => x.ready);
    if (p) crash(w, p, 'Error', 'killed by operator');
  },
  say(w, { kind = 'Normal', reason, obj, msg }) {
    note(w, kind, reason, obj, msg);
  },
};

export const ACTIONS = Object.keys(DO);

export function act(w, a) {
  if (!DO[a.do]) throw new Error(`Unknown action "${a.do}"`);
  DO[a.do](w, a);
}

export function step(w) {
  stepControl(w);
  stepCluster(w);
  stepFlow(w);
  stepWatch(w);
  record(w);
  w.t++;
}

/**
 * Start a scenario: apply its setup, then let it settle.
 * @param scn { seed?, warm?, setup?: Action[], events?: {at, do, ...}[] }
 */
export function start(scn = {}) {
  const w = createWorld({ seed: scn.seed ?? 7, warm: scn.warm ?? 90 });
  for (const a of scn.setup || []) if (a.do === 'config') act(w, a);
  bootstrap(w);
  for (const a of scn.setup || []) if (a.do !== 'config') act(w, a);
  while (w.t < 0) {
    due(w, scn);
    step(w);
  }
  w.events = w.events.filter((e) => e.t >= -5);
  w.slo.spentHere = 0;
  return w;
}

const due = (w, scn) => {
  for (const e of scn.events || []) if (e.at === w.t) act(w, e);
};

/** Move a scenario forward one second, applying whatever is due. `log` is the learner's own actions. */
export function tick(w, scn = {}, log = []) {
  due(w, scn);
  for (const e of log) if (e.at === w.t) act(w, e);
  step(w);
}

/** Run a scenario from the beginning with a given list of actions. Same inputs, same world, always. */
export function run(scn, log = [], secs = 600) {
  const w = start(scn);
  while (w.t < secs) tick(w, scn, log);
  return w;
}

/** Read a series between two times, in scenario seconds. */
export function slice(w, key, from = 0, to = w.t) {
  const s = w.series[key] || [];
  return s.slice(from - w.series.t0, to - w.series.t0);
}
export { defaultValues, defaultInfra };
