// Does the simulator obey the rules real systems obey?

import test from 'node:test';
import assert from 'node:assert/strict';
import { start, tick, run, slice, act, podsOf, APPS } from '../src/engine/index.js';
import { waitFor, quantile, tailOver, noise } from '../src/engine/math.js';

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const cfg = (apps, infra = {}) => ({ do: 'config', apps, infra });
const set = (path, val) => ({ do: 'patch', path, val });
const at = (t, a) => ({ at: t, ...a });
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} should be within ${tol} of ${b}`);

test('a quiet system is healthy and stays healthy for an hour', () => {
  const w = run({}, [], 3600);
  assert.ok(Math.min(...slice(w, 'good', 0, 3600)) > 0.999);
  assert.equal(Object.values(w.alerts).filter((a) => a.firing !== null).length, 0);
  assert.equal(
    w.pods.reduce((s, p) => s + p.restarts, 0),
    0,
  );
});

test('the same scenario always gives the same world', () => {
  const scn = { events: [at(20, { do: 'killNode' }), at(60, { do: 'surge', x: 2, ramp: 30 })] };
  assert.deepEqual(run(scn, [], 300), run(scn, [], 300));
});

test('stepping by hand and running at once agree', () => {
  const scn = { events: [at(10, { do: 'pay', slow: 5 })] };
  const w = start(scn);
  while (w.t < 120) tick(w, scn, []);
  assert.deepEqual(w, run(scn, [], 120));
});

test('two timelines share the same weather until something different is done', () => {
  const a = run({}, [], 200);
  const b = run({}, [at(100, { do: 'shed', pct: 50 })], 200);
  assert.deepEqual(slice(a, 'rps', 0, 200), slice(b, 'rps', 0, 200), 'visitors do not depend on what we do');
  assert.deepEqual(slice(a, 'good', 0, 100), slice(b, 'good', 0, 100));
  assert.notDeepEqual(slice(a, 'good', 100, 200), slice(b, 'good', 100, 200));
});

test('the world survives a trip through JSON', () => {
  const scn = { events: [at(20, { do: 'heavy', cores: 1.5 })] };
  const w = start(scn);
  while (w.t < 60) tick(w, scn);
  const copy = JSON.parse(JSON.stringify(w));
  while (w.t < 120) {
    tick(w, scn);
    tick(copy, scn);
  }
  assert.deepEqual(slice(copy, 'good', 0, 120), slice(w, 'good', 0, 120));
});

test('one server waits as M/M/1 says', () => {
  for (const rho of [0.3, 0.5, 0.8, 0.9]) near(waitFor(10, rho, 1), (10 * rho) / (1 - rho), 0.001, `rho ${rho}`);
});

test('more servers wait less at the same load, and never negative', () => {
  for (const rho of [0.2, 0.6, 0.9]) assert.ok(waitFor(10, rho, 8) < waitFor(10, rho, 2));
  assert.equal(waitFor(10, 0, 4), 0);
});

test('percentiles and tail shares are inverses', () => {
  const d = { p50: 20, p99: 300 };
  for (const p of [0.5, 0.9, 0.99]) near(1 - tailOver(d, quantile(d, p)), p, 0.002, `p${p * 100}`);
});

test('noise is uniform enough to be weather', () => {
  const xs = Array.from({ length: 5000 }, (_, i) => noise(7, 'x', i));
  near(mean(xs), 0.5, 0.02, 'mean');
  assert.ok(Math.min(...xs) >= 0 && Math.max(...xs) < 1);
});

test('Little’s law: requests inside = arrival rate x time inside', () => {
  const w = run({ events: [at(0, { do: 'pay', slow: 4 })] }, [], 120);
  const f = w.flow.checkout;
  near(f.conc, (f.done * f.hold) / 1000, 1e-6, 'checkout concurrency');
  assert.ok(f.busy > 0.2, 'slow payments keep workers busy');
});

test('nothing is lost: what arrives is answered, refused or still waiting', () => {
  const scn = { events: [at(0, { do: 'surge', x: 5, ramp: 60 })] };
  const w = start(scn);
  let before = 0;
  while (w.t < 200) {
    tick(w, scn);
    for (const a of ['web', 'catalog', 'checkout']) {
      const f = w.flow[a];
      const q = (w.prev ??= {})[a] || 0;
      if (f.n) near(f.arr + q - f.lost, f.done + f.rej + f.q, 1e-6 * (1 + f.arr), `${a} at ${w.t}`);
      w.prev[a] = f.q;
    }
    before = w.t;
  }
  assert.equal(before, 200);
});

test('Kubernetes takes 50 s to notice a dead machine and 5 more minutes to move its pods', () => {
  const scn = { events: [at(10, { do: 'killNode' })] };
  const w = start(scn);
  let notReady = null;
  let evicted = null;
  while (w.t < 500) {
    tick(w, scn);
    if (notReady === null && w.nodes.some((n) => n.notReady)) notReady = w.t - 1;
    if (evicted === null && w.events.some((e) => e.reason === 'TaintManagerEviction')) evicted = w.t - 1;
  }
  near(notReady, 60, 1, 'NotReady');
  near(evicted, 360, 1, 'eviction');
});

test('a rolling update never drops below 75% of the pods', () => {
  const scn = { events: [at(5, { do: 'restart', app: 'web' })] };
  const w = start(scn);
  let low = 99;
  while (w.t < 120) {
    tick(w, scn);
    low = Math.min(low, podsOf(w, 'web').filter((p) => p.ready).length);
  }
  assert.ok(low >= 5, `${low} of 6`); // floor(6 * 0.25) = 1 may be missing
  assert.equal(new Set(podsOf(w, 'web').map((p) => p.rev)).size, 1);
});

test('Argo CD undoes a manual change within 10 seconds, unless auto-sync is off', () => {
  const by = (setup) =>
    run({ setup, events: [at(10, { do: 'set', app: 'web', patch: { replicas: 9 } })] }, [], 30).live.web.replicas;
  assert.equal(by([]), 6);
  assert.equal(by([{ do: 'argo', app: 'web', op: 'off' }]), 9);
});

test('Terraform puts back what was changed by hand', () => {
  const w = run(
    {
      setup: [{ do: 'aws', key: 'node_count', val: 4 }],
      events: [at(20, { do: 'merge', author: 'x', msg: 'ttl', infra: { dns_ttl: 30 }, apply: true })],
    },
    [],
    60,
  );
  assert.equal(w.aws.dns_ttl, 30);
  assert.equal(w.aws.node_count, 3);
});

// Metastable failures, as measured by Huang et al., "Metastable Failures in the
// Wild", OSDI ’22: whether a system comes back depends on small differences in
// how long the trigger lasts and how much load there is.
const storm = ({ dur = 30, rps = 300, retries = 3, budget = 0 }) => {
  const app = { retries, retryBudget: budget };
  const w = run(
    {
      setup: [
        cfg({ web: app, catalog: app, checkout: { ...app, retries: Math.min(2, retries) } }),
        set('redis.max', 0.86),
        { do: 'users', rps },
      ],
      events: [at(20, set('db.slow', 2)), at(20 + dur, set('db.slow', 1))],
    },
    [],
    400,
  );
  return mean(slice(w, 'buy', 350, 400));
};
test('a long trigger leaves the system stuck, a short one does not', () => {
  assert.ok(storm({ dur: 30 }) < 0.1, 'stuck');
  assert.ok(storm({ dur: 6 }) > 0.98, 'recovered');
});
test('with 30% less load the same trigger is survived', () => {
  assert.ok(storm({ rps: 210 }) > 0.98);
});
test('without retries, or with a retry budget, it is survived', () => {
  assert.ok(storm({ retries: 0 }) > 0.98);
  assert.ok(storm({ budget: 10 }) > 0.98);
});
test('there is one tipping point, and it is sharp', () => {
  const back = [2, 4, 5, 6, 7, 8, 10, 15, 20, 30, 60].map((dur) => storm({ dur }) > 0.98);
  assert.equal(back.filter((x, i) => i && x !== back[i - 1]).length, 1, back.join(' '));
});

test('every action name a scenario can use exists', () => {
  assert.throws(() => act(start({}), { do: 'nonsense' }), /Unknown action/);
  for (const a of APPS) assert.ok(start({}).live[a]);
});
