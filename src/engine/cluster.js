// Kubernetes, as far as Nightjar needs it: a Deployment controller, a
// scheduler, the kubelet's probes and restarts, an autoscaler, and machines
// that can die. Timings are the real defaults, taken from the Kubernetes docs.

import { noise, clamp } from './math.js';
import { APPS, AZS, NODE, RELEASES, addNode, note } from './world.js';

export const GRACE = { node: 50, target: 30, evict: 300 }; // seconds
const PROBE = { period: 10, failures: 3, timeoutMs: 1000 };
const LETTERS = 'bcdfghjklmnpqrstvwxz2456789';

const word = (w, name, n) =>
  Array.from({ length: n }, (_, i) => LETTERS[Math.floor(noise(w.seed, name + i, i * 7) * LETTERS.length)]).join('');
export const podsOf = (w, a) => w.pods.filter((p) => p.app === a);
export const nodeOf = (w, p) => w.nodes.find((n) => n.id === p.node);
export const specOf = (w, p) =>
  (w.rollout[p.app].history.find((h) => h.rev === p.rev) || w.rollout[p.app].history.at(-1)).spec;
export const traits = (a, tag) => ({
  cpuMs: 10,
  err: 0,
  queries: 0,
  leak: 0,
  crash: false,
  ...(RELEASES[a][tag] || {}),
});

function addPod(w, a, rev) {
  const id = ++w.uid;
  const p = {
    id,
    app: a,
    rev,
    name: `${a}-${word(w, `rs/${a}/${rev}`, 9)}-${word(w, `pod/${id}`, 5)}`,
    node: null,
    born: w.t,
    phase: 'Pending',
    why: '',
    started: null,
    ready: false,
    restarts: 0,
    crashes: 0,
    until: null,
    rf: 0,
    lf: 0,
    mem: 0,
    cpu: 0,
    last: null,
  };
  w.pods.push(p);
  return p;
}

/** Put the first pods in place, already warmed up, so t = 0 is a working system. */
export function bootstrap(w) {
  for (const a of APPS) for (let i = 0; i < w.live[a].replicas; i++) addPod(w, a, 1);
  schedule(w);
  for (const p of w.pods) {
    Object.assign(p, {
      born: w.t - 90000 - p.id * 60,
      started: w.t - 90000 - p.id * 60,
      phase: 'Running',
      ready: true,
    });
  }
}

const used = (w, n) => {
  let cpu = 0;
  let mem = 0;
  for (const p of w.pods)
    if (p.node === n.id) {
      const s = specOf(w, p);
      cpu += s.cpuRequest;
      mem += s.memRequest;
    }
  return { cpu, mem };
};
export const requested = used;

function schedule(w) {
  for (const p of w.pods) {
    if (p.node !== null) continue;
    const s = specOf(w, p);
    let best = null;
    let score = Infinity;
    let cpuShort = 0;
    for (const n of w.nodes) {
      if (!n.ready || n.notReady || n.cordoned || n.pressure) continue;
      const u = used(w, n);
      if (u.cpu + s.cpuRequest > NODE.allocCpu || u.mem + s.memRequest > NODE.allocMem) {
        cpuShort++;
        continue;
      }
      const mates = w.pods.filter((x) => x.app === p.app && x.node !== null && x.rev === p.rev);
      const inAz = mates.filter((x) => nodeOf(w, x)?.az === n.az).length;
      const onNode = mates.filter((x) => x.node === n.id).length;
      // Spread: fewest siblings in the zone, then on the node, then the emptiest node.
      // Packed: the fullest node that still fits, which is what bin-packing gives you.
      const v = s.spread
        ? inAz * 100 + onNode * 10 + u.cpu / NODE.allocCpu
        : -u.cpu / NODE.allocCpu + AZS.indexOf(n.az) * 0.001;
      if (v < score) {
        score = v;
        best = n;
      }
    }
    if (best) {
      p.node = best.id;
      p.phase = 'Creating';
      p.why = '';
      p.until = w.t + 3 + Math.floor(noise(w.seed, 'pull', p.id) * 4);
    } else {
      const why = `0/${w.nodes.length} nodes are available: ${cpuShort} Insufficient cpu${w.nodes.length - cpuShort ? `, ${w.nodes.length - cpuShort} not schedulable` : ''}.`;
      if (p.why !== why) note(w, 'Warning', 'FailedScheduling', `pod/${p.name}`, why);
      p.why = why;
    }
  }
}

export function removePod(w, p) {
  // The gateway hears about it a moment later. Until then it keeps sending visitors.
  if (w.gw && p.app === 'web' && p.ready && nodeOf(w, p)?.deadAt === null)
    w.gw.ghosts.push({ id: p.id, p, name: p.name, at: w.t, pre: specOf(w, p).preStop || 0 });
  w.pods.splice(w.pods.indexOf(p), 1);
}

/** Which pod goes first when scaling down: the least useful one. */
const doomed = (w) => (a, b) =>
  (a.node !== null) - (b.node !== null) || a.ready - b.ready || b.born - a.born || b.id - a.id;

function reconcile(w, a) {
  const ro = w.rollout[a];
  const want = Math.max(0, Math.round(w.live[a].replicas));
  const pods = podsOf(w, a);
  let cur = pods.filter((p) => p.rev === ro.rev);
  let old = pods.filter((p) => p.rev !== ro.rev);

  if (ro.canary) {
    const c = ro.canary;
    const size = c.aborted ? 0 : Math.max(1, Math.ceil(want * 0.1));
    while (cur.length < size) cur.push(addPod(w, a, ro.rev));
    while (cur.length > size) removePod(w, cur.sort(doomed(w)).shift());
    while (old.length < want) old.push(addPod(w, a, c.stable));
    while (old.length > want) removePod(w, old.sort(doomed(w)).shift());
    if (c.aborted) return;
    judgeCanary(w, a, cur);
    return;
  }

  const surge = Math.ceil(want * 0.25);
  const floor = want - Math.floor(want * 0.25);
  if (!old.length) {
    while (cur.length < want) cur.push(addPod(w, a, ro.rev));
    while (cur.length > want) removePod(w, cur.sort(doomed(w)).shift());
    return;
  }
  const room = Math.min(want - cur.length, want + surge - pods.length);
  for (let i = 0; i < room; i++) cur.push(addPod(w, a, ro.rev));
  while (cur.length > want) removePod(w, cur.sort(doomed(w)).shift());
  let kill = cur.length + old.length - floor - cur.filter((p) => !p.ready).length;
  for (const p of old.sort(doomed(w))) {
    if (kill <= 0) break;
    removePod(w, p);
    kill--;
  }
  if (!podsOf(w, a).some((p) => p.rev !== ro.rev))
    note(w, 'Normal', 'RolloutComplete', `deployment/${a}`, `${a}:${w.live[a].image} is fully rolled out`);
}

function judgeCanary(w, a, cur) {
  const ro = w.rollout[a];
  const c = ro.canary;
  const now = traits(a, w.live[a].image);
  const was = traits(a, ro.history.find((h) => h.rev === c.stable).spec.image);
  const cost = (x) => x.cpuMs + x.queries * 2.5;
  const reason =
    now.crash || cur.some((p) => p.restarts > 1)
      ? 'canary pods keep restarting'
      : !RELEASES[a][w.live[a].image]
        ? 'the image of the canary cannot be pulled'
        : now.err > 0.02
          ? `${Math.round(now.err * 100)}% of canary requests failed`
          : cost(now) > cost(was) * 1.5
            ? `canary latency is ${(cost(now) / cost(was)).toFixed(1)}x stable`
            : null;
  if (!c.readyAt && (cur.every((p) => p.ready) || w.t - c.since > 60)) c.readyAt = w.t;
  if (c.readyAt && w.t - c.readyAt >= 60) {
    if (reason) {
      c.aborted = true;
      c.reason = reason;
      note(
        w,
        'Warning',
        'RolloutAborted',
        `rollout/${a}`,
        `Analysis failed: ${reason}. Back to ${ro.history.find((h) => h.rev === c.stable).spec.image}.`,
      );
    } else {
      ro.canary = null;
      note(w, 'Normal', 'RolloutPromoted', `rollout/${a}`, 'Analysis passed, continuing to 100%');
    }
  }
}

/** Register a template change as a new revision, as the Deployment controller would. */
export function newRevision(w, a) {
  const ro = w.rollout[a];
  const spec = { ...w.live[a] };
  const stable = ro.canary?.aborted ? ro.canary.stable : ro.rev;
  ro.rev = Math.max(...ro.history.map((h) => h.rev)) + 1;
  ro.history.push({ rev: ro.rev, t: w.t, spec });
  if (ro.history.length > 14) ro.history.shift();
  ro.canary =
    spec.canary && spec.image !== ro.history.find((h) => h.rev === stable)?.spec.image
      ? { since: w.t, stable, aborted: false }
      : null;
  note(w, 'Normal', 'ScalingReplicaSet', `deployment/${a}`, `New revision ${ro.rev}: ${a}:${spec.image}`);
}

function crash(w, p, reason, msg) {
  if (p.started !== null && w.t - p.started > 600) p.crashes = 0;
  p.crashes++;
  p.restarts++;
  const delay = p.crashes <= 1 ? 1 : Math.min(300, 10 * 2 ** (p.crashes - 2));
  Object.assign(p, {
    ready: false,
    started: null,
    until: w.t + delay,
    phase: delay > 5 ? 'CrashLoopBackOff' : 'Restarting',
    last: { reason, t: w.t, msg },
    rf: 0,
    lf: 0,
    mem: 0,
  });
  if (p.ill === 'down' || p.ill === 'hang') delete p.ill; // a fresh process
  note(
    w,
    'Warning',
    reason === 'OOMKilled' ? 'OOMKilling' : reason === 'Unhealthy' ? 'Killing' : 'BackOff',
    `pod/${p.name}`,
    msg,
  );
}
export { crash };

/** Nobody ever pushed this tag. The kubelet tries again and again, and waits longer each time. */
function pull(w, p, tag) {
  p.pulls = (p.pulls || 0) + 1;
  p.phase = p.pulls === 1 ? 'ErrImagePull' : 'ImagePullBackOff';
  p.until = w.t + Math.min(300, 10 * 2 ** (p.pulls - 1));
  const image = `nightjar/${p.app}:${tag}`;
  note(
    w,
    'Warning',
    p.pulls === 1 ? 'Failed' : 'BackOff',
    `pod/${p.name}`,
    p.pulls === 1 ? `Failed to pull image "${image}": ${image}: not found` : `Back-off pulling image "${image}"`,
  );
}

function kubelet(w, p) {
  const n = nodeOf(w, p);
  if (!n || n.deadAt !== null) return;
  const s = specOf(w, p);
  const f = w.flow[p.app];
  const tr = traits(p.app, s.image);
  if (p.started === null) {
    if (p.until !== null && w.t < p.until) return;
    if (!RELEASES[p.app][s.image]) return pull(w, p, s.image);
    Object.assign(p, { started: w.t, phase: 'Running', until: null, rf: 0, lf: 0, ready: s.readiness === 'none' });
    return;
  }
  const age = w.t - p.started;
  if (tr.crash && age >= 3) {
    crash(w, p, 'Error', 'Error: PAYMENTS_KEY is not set (exit code 1)');
    return;
  }

  const share = p.ready ? 1 : 0;
  const perPod = f.n ? f.conc / f.n : 0;
  p.mem = (118 + (tr.leak * age) / 60 + share * perPod * 1.4) * (0.94 + noise(w.seed, 'mem', p.id) * 0.12);
  if (p.mem > s.memLimit) {
    crash(w, p, 'OOMKilled', `Container ${p.app} exceeded its memory limit of ${s.memLimit}Mi (exit code 137)`);
    return;
  }

  const booted = age >= s.startup;
  const sick = p.ill === 'down' || p.ill === 'hang'; // probes notice silence, and nothing subtler
  if ((w.t + p.id * 3) % PROBE.period) {
    // Between probes the only thing that changes is a pod finishing its start-up.
    if (!p.ready && booted && s.readiness === 'self' && p.rf < PROBE.failures) p.ready = true;
    if (!p.ready && booted && s.readiness === 'deep' && p.rf === 0 && depsOk(w, p.app)) p.ready = true;
    return;
  }
  if (booted && s.readiness !== 'none') {
    const ok = !sick && (s.readiness === 'self' || depsOk(w, p.app));
    p.rf = ok ? 0 : p.rf + 1;
    if (ok) p.ready = true;
    else if (p.rf >= PROBE.failures && p.ready) {
      p.ready = false;
      note(
        w,
        'Warning',
        'Unhealthy',
        `pod/${p.name}`,
        sick
          ? 'Readiness probe failed: GET /ready: context deadline exceeded'
          : 'Readiness probe failed: GET /ready: 503 database check failed',
      );
    }
  }
  if (booted && s.liveness !== 'none') {
    const hung = sick || (s.liveness === 'shared' && f.wait > PROBE.timeoutMs);
    const dep = s.liveness === 'deep' && !depsOk(w, p.app);
    p.lf = hung || dep ? p.lf + 1 : 0;
    if (p.lf >= PROBE.failures) {
      crash(
        w,
        p,
        'Unhealthy',
        `Liveness probe failed: GET /healthz: ${dep ? '503 database check failed' : 'context deadline exceeded'}. Container will be restarted`,
      );
    }
  }
}

/** What a "deep" health check sees: is everything I depend on answering quickly? */
function depsOk(w, a) {
  const e = w.edges[`${a}>db`] || w.edges[`${a}>catalog`];
  return !e || e.f < 0.5;
}

function machines(w) {
  for (const n of w.nodes) {
    if (!n.ready && w.t - n.born >= 75 && n.deadAt === null) {
      n.ready = true;
      note(w, 'Normal', 'NodeReady', `node/${n.name}`, `Node ${n.name} joined in us-east-1${n.az}`);
    }
    if (n.deadAt !== null) {
      const gone = w.t - n.deadAt;
      if (gone === GRACE.node) {
        n.notReady = true;
        note(w, 'Warning', 'NodeNotReady', `node/${n.name}`, `No heartbeat for ${GRACE.node}s`);
      }
      for (const p of w.pods.filter((x) => x.node === n.id)) {
        if (gone >= (p.app === 'web' && !w.gw ? GRACE.target : GRACE.node)) p.ready = false;
        if (gone >= GRACE.node + GRACE.evict) {
          note(w, 'Normal', 'TaintManagerEviction', `pod/${p.name}`, 'Deleting pod from unreachable node');
          removePod(w, p);
        }
      }
      if (gone >= 180 && !n.replaced && w.lostAz !== n.az) {
        n.replaced = true;
        note(
          w,
          'Normal',
          'InstanceReplaced',
          `node/${n.name}`,
          'Auto Scaling group is replacing an unhealthy instance',
        );
        addNode(w, n.az);
      }
      continue;
    }
    // Disk: a slow drip, plus whatever pods in debug mode dump into /tmp.
    let write = 0.0004;
    for (const p of w.pods)
      if (p.node === n.id && p.ready && specOf(w, p).logLevel === 'debug')
        write += 0.0005 * ((w.flow[p.app].done || 0) / Math.max(1, w.flow[p.app].n || 1));
    n.disk = clamp(n.disk + write, 0, 100);
    if (n.disk >= 85 && !n.pressure) {
      n.pressure = true;
      n.pressureAt = w.t;
      note(
        w,
        'Warning',
        'EvictionThresholdMet',
        `node/${n.name}`,
        'Attempting to reclaim ephemeral-storage: imagefs.available < 15%',
      );
      for (const p of w.pods.filter((x) => x.node === n.id)) {
        note(w, 'Warning', 'Evicted', `pod/${p.name}`, 'The node was low on resource: ephemeral-storage');
        removePod(w, p);
      }
      n.disk = 46;
    }
    if (n.pressure && w.t - n.pressureAt >= 300 && n.disk < 80) {
      n.pressure = false;
      note(w, 'Normal', 'NodeHasNoDiskPressure', `node/${n.name}`, 'Disk pressure cleared');
    }
  }
  w.nodes = w.nodes.filter(
    (n) =>
      !(n.deadAt !== null && w.t - n.deadAt > GRACE.node + GRACE.evict + 30 && !w.pods.some((p) => p.node === n.id)),
  );

  // Keep the node group at the size AWS was asked for.
  const alive = w.nodes.filter((n) => n.deadAt === null);
  if (
    w.aws.node_autoscaling &&
    alive.every((n) => n.ready) &&
    alive.length < w.aws.node_max &&
    w.pods.some((p) => p.node === null && w.t - p.born > 10)
  ) {
    w.aws.node_count = alive.length + 1;
  }
  const zones = AZS.filter((z) => z !== w.lostAz);
  const target = w.lostAz ? Math.min(w.aws.node_count, w.aws.node_max) : w.aws.node_count;
  const waiting = w.nodes.filter((n) => n.deadAt !== null && !n.replaced && w.lostAz !== n.az).length;
  if (alive.length + waiting < target && (!w.lostAz || w.aws.node_autoscaling || w.rebalance)) {
    const az = zones
      .slice()
      .sort((x, y) => alive.filter((n) => n.az === x).length - alive.filter((n) => n.az === y).length)[0];
    addNode(w, az);
  }
  if (alive.length > w.aws.node_count) {
    const n = alive.filter((x) => x.ready).at(-1);
    if (n) {
      for (const p of w.pods.filter((x) => x.node === n.id)) removePod(w, p);
      w.nodes.splice(w.nodes.indexOf(n), 1);
    }
  }
}

function autoscale(w, a) {
  const s = w.live[a];
  const ro = w.rollout[a];
  const f = w.flow[a];
  ro.cpuSeen = ro.cpuSeen === undefined ? f.cpu : ro.cpuSeen * 0.94 + f.cpu * 0.06; // metrics-server is always a little behind
  if (!s.hpaMax || w.t % 15) return;
  const n = podsOf(w, a).filter((p) => p.ready).length;
  if (!n) return;
  const ratio = (ro.cpuSeen * 1000) / n / s.cpuRequest / (s.hpaTarget / 100);
  let want = Math.abs(ratio - 1) <= 0.1 ? s.replicas : Math.ceil(n * ratio);
  want = clamp(want, s.hpaMin || 1, s.hpaMax);
  ro.recs.push([w.t, want]);
  ro.recs = ro.recs.filter(([t]) => w.t - t <= 300);
  if (want > s.replicas) want = Math.min(want, Math.max(s.replicas * 2, s.replicas + 4));
  else want = Math.min(s.replicas, Math.max(...ro.recs.map((r) => r[1])));
  if (want !== s.replicas) {
    note(
      w,
      'Normal',
      'SuccessfulRescale',
      `hpa/${a}`,
      `New size: ${want}; reason: cpu resource utilization ${want > s.replicas ? 'above' : 'below'} target`,
    );
    s.replicas = want;
  }
}

export function stepCluster(w) {
  machines(w);
  for (const a of APPS) autoscale(w, a);
  for (const a of APPS) reconcile(w, a);
  schedule(w);
  for (const p of w.pods.slice()) if (p.node !== null) kubelet(w, p);
}

/**
 * How much work an app can do this second, from the pods that are really
 * there. `eps` is what the load balancer believes; `n` is what is true.
 */
export function capacity(w, a) {
  const listed = w.pods.filter((p) => p.app === a && p.ready && p.node !== null);
  let dead = 0;
  let cold = 0;
  const up = [];
  for (const p of listed) {
    if (nodeOf(w, p).deadAt !== null) dead++;
    else if (p.started === null || w.t - p.started < specOf(w, p).startup) cold++;
    else up.push(p);
  }
  const n = up.length;
  const avg = (fn) => (n ? up.reduce((s, p) => s + fn(specOf(w, p), traits(a, specOf(w, p).image), p), 0) / n : 0);
  const spec = n ? specOf(w, up[up.length - 1]) : w.live[a];
  return {
    eps: listed.length,
    n,
    dead: listed.length ? dead / listed.length : 0,
    cold: listed.length ? cold / listed.length : 0,
    up,
    spec,
    slots: n * avg((s) => s.workers),
    cpuMs: avg((s, r) => r.cpuMs) || traits(a, w.live[a].image).cpuMs,
    err: avg((s, r) => r.err),
    queries: avg((s, r) => r.queries),
    queueMax: n * avg((s) => s.queueMax),
    pool: n * avg((s) => s.pool),
  };
}

/** Share each machine's CPU between the pods that want it; returns millicores granted per app. */
export function shareCpu(w, demand) {
  const grant = Object.fromEntries(APPS.map((a) => [a, 0]));
  for (const n of w.nodes) {
    if (n.deadAt !== null || !n.ready) {
      n.cpu = 0;
      continue;
    }
    const here = [];
    for (const a of APPS) {
      const d = demand[a];
      for (const p of d.up)
        if (p.node === n.id) {
          const s = specOf(w, p);
          here.push({
            a,
            p,
            weight: s.cpuRequest,
            limit: s.cpuLimit || NODE.cpu,
            want: Math.min(d.per, s.cpuLimit || NODE.cpu),
          });
        }
    }
    if (n.stress) here.push({ a: null, weight: 100, limit: NODE.cpu, want: n.stress });
    const total = NODE.allocCpu;
    const wanted = here.reduce((s, x) => s + x.want, 0);
    if (wanted <= total) {
      for (const x of here) {
        x.got = Math.min(x.limit, x.want + (total - wanted));
      }
    } else {
      // Water-filling by weight, which is what the kernel's scheduler does with cpu.weight.
      let left = total;
      let open = here.slice();
      for (const x of here) x.got = 0;
      while (open.length && left > 1) {
        const ws = open.reduce((s, x) => s + x.weight, 0);
        const lim = open.filter((x) => x.want - x.got <= (left * x.weight) / ws);
        if (!lim.length) {
          for (const x of open) x.got += (left * x.weight) / ws;
          left = 0;
          break;
        }
        for (const x of lim) {
          left -= x.want - x.got;
          x.got = x.want;
        }
        open = open.filter((x) => !lim.includes(x));
      }
    }
    for (const x of here) if (x.a) grant[x.a] += x.got;
  }
  return grant;
}
