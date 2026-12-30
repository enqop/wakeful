// The gateway in the simulator against the real NGINX, the real Traefik and a
// real Gateway API implementation. Their results are in
// labs/front-door/measured.json; run the lab to make your own.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { run, start, tick, act, resolve, parseRule, rulesOf, shares, slice } from '../src/engine/index.js';
import { exec } from '../src/shell/index.js';
import { DIALECTS, text } from '../src/content/dialects.js';
import { INTENTS, specFor, ACCIDENTS, RULES, CHAPTER } from '../src/content/door.js';
import { byId } from '../src/content/experiments.js';

const real = JSON.parse(readFileSync(new URL('../labs/front-door/measured.json', import.meta.url)));
const near = (a, b, by, what) =>
  assert.ok(Math.abs(a - b) <= by, `${what}: simulator ${a.toFixed(3)}, real ${b.toFixed(3)}`);
const web = { do: 'config', apps: { web: { replicas: 4 } } }; // four pods, as in the lab
/** Share of visitors who got something other than a page, in the seconds after it went wrong. */
const bad = (door, kind, { secs = 10, key = 'bad' } = {}) => {
  const w = run(
    { setup: [web, { do: 'config', door }], events: [{ at: 40, do: 'ill', kind, i: 1, slowMs: 900 }] },
    [],
    60,
  );
  const s = slice(w, key, 42, 42 + secs);
  return s.reduce((a, b) => a + b, 0) / s.length;
};

test('one pod of four has crashed', () => {
  const m = real.proxies.down;
  const traefik = (m['Traefik, GET'].bad + m['Traefik, POST'].bad) / 2; // two runs that share one rotation
  near(bad({ engine: 'nginx' }, 'down'), m['NGINX, GET'].bad, 0.01, 'NGINX');
  near(bad({ engine: 'traefik' }, 'down'), traefik, 0.02, 'Traefik');
  near(bad({ engine: 'traefik', tries: 2 }, 'down'), m['Traefik with retry, GET'].bad, 0.02, 'Traefik with retry');
});
test('one pod takes the request and dies', () => {
  const m = real.proxies.reset;
  near(bad({ engine: 'nginx' }, 'reset'), m['NGINX, GET'].bad, 0.02, 'NGINX');
  near(bad({ engine: 'traefik' }, 'reset'), m['Traefik, GET'].bad, 0.02, 'Traefik');
  near(
    bad({ engine: 'traefik', tries: 2 }, 'reset'),
    m['Traefik with retry, GET'].bad,
    0.02,
    'Traefik with retry, which does not cover this',
  );
});
test('one machine goes silent, and the default timeouts are longer than anyone waits', () => {
  for (const [engine, name] of [
    ['nginx', 'NGINX'],
    ['traefik', 'Traefik'],
  ])
    near(bad({ engine }, 'hang', { key: 'gw.none' }), real.proxies.silent[`${name}, GET`].bad, 0.02, name);
});
test('one pod fails fast', () => {
  const m = real.proxies.fast;
  near(bad({ engine: 'nginx' }, 'fail'), m['NGINX, in turn'].bad, 0.02, 'in turn');
  near(bad({ engine: 'nginx', on5xx: true }, 'fail'), m['NGINX, a 500 also means "try another"'].bad, 0.02, 'http_500');
  assert.ok(bad({ engine: 'nginx', lb: 'least' }, 'fail') > 0.55, 'least_conn pours visitors into the broken pod');
  assert.ok(bad({ engine: 'nginx', lb: 'least' }, 'fail') > bad({ engine: 'traefik', lb: 'two' }, 'fail'));
});
test('who gets how much, with the lab’s own numbers', () => {
  const share = (r) => r.pods['pod-1'] / Object.values(r.pods).reduce((a, b) => a + b);
  const { slow, fast } = real.proxies;
  const at = (lb, kinds, slowHold) => shares(lb, kinds, 250, 0.04, slowHold);
  near(at('least', { ok: 3, slow: 1 }, 0.9).slow, share(slow['NGINX, least_conn']), 0.01, 'slow pod, least_conn');
  near(at('two', { ok: 3, slow: 1 }, 0.9).slow, share(slow['Traefik, p2c']), 0.012, 'slow pod, p2c');
  near(at('turn', { ok: 3, slow: 1 }, 0.9).slow, share(slow['NGINX, in turn']), 0.001, 'slow pod, in turn');
  near(at('least', { ok: 3, quick: 1 }).quick, fast['NGINX, least_conn'].bad, 0.05, 'failing pod, least_conn');
  near(at('two', { ok: 3, quick: 1 }).quick, fast['Traefik, p2c'].bad, 0.05, 'failing pod, p2c');
});
test('shares always add up', () => {
  for (const lb of ['turn', 'least', 'two'])
    for (let ok = 0; ok < 9; ok++)
      for (let quick = 0; quick < 3; quick++)
        for (let slow = 0; slow < 3; slow++) {
          if (!ok && !quick && !slow) continue;
          const s = shares(lb, { ok, quick, slow }, 300, 0.02);
          near(s.ok + s.quick + s.slow, 1, 1e-6, `${lb} ${ok}/${quick}/${slow}`);
          assert.ok(Object.values(s).every((x) => x >= -1e-9));
        }
});

test('Gateway API: a split, a split to nowhere, and nobody ready', () => {
  const g = real.gateway;
  const go = (door, svc) => {
    const w = run({ setup: [{ do: 'config', door: { engine: 'traefik', weight: 10, ...door } }, ...svc] }, [], 40);
    return [w.series['gw.500'].at(-1), w.series['gw.503'].at(-1)];
  };
  near(go({}, [{ do: 'service', name: 'web-next' }])[0], 0, 0.001, 'both exist');
  near(
    go({ next: 'web-nxt' }, [{ do: 'service', name: 'web-next' }])[0],
    g.nowhere.c['500'] / g.nowhere.n,
    0.001,
    'a typo',
  );
  near(
    go({}, [{ do: 'service', name: 'web-next', ready: false }])[1],
    0.1 * (g.empty.c['503'] / g.empty.n),
    0.001,
    'nobody ready',
  );
});
test('Gateway API: which rule wins, as the real one decided', () => {
  const rules = [
    ['a-broad', 'PathPrefix /'],
    ['b-prefix', 'PathPrefix /events'],
    ['c-testers', 'PathPrefix /events x-tester=yes -> catalog-next'],
    ['d-exact', 'Exact /events/9 -> catalog-next'],
  ].map(([n, t]) => parseRule(n, t));
  for (const [path, headers, code, pod] of real.gateway.wins) {
    const { win } = resolve(rules, { path, headers });
    assert.equal(code, 200);
    assert.equal(
      win.to === 'catalog-next',
      pod.startsWith('catalog-next'),
      `${path} ${JSON.stringify(headers)} went to ${win.name}`,
    );
  }
});
test('rules: segments, letters, methods, slashes', () => {
  const r = (...t) => t.map((x, i) => parseRule(`r${i}`, x));
  const who = (rules, q) => resolve(rules, q).win?.name ?? null;
  assert.equal(who(r('PathPrefix /events'), { path: '/eventsale' }), null);
  assert.equal(who(r('PathPrefix /events'), { path: '/events/7' }), 'r0');
  assert.equal(who(r('PathPrefix /events/'), { path: '/events' }), 'r0');
  assert.equal(who(r('PathPrefix /events'), { path: '/Events' }), null);
  assert.equal(who(r('Exact /orders'), { path: '/orders/' }), null);
  assert.equal(who(r('PathPrefix /', 'PathPrefix / POST'), { path: '/x', method: 'POST' }), 'r1');
  assert.equal(
    who(r('PathPrefix /a x=1 y=2', 'PathPrefix /a z=1'), { path: '/a', headers: { x: '1', y: '2', z: '1' } }),
    'r0',
  );
  assert.throws(() => parseRule('x', 'events'), /is not a rule/);
  assert.equal(resolve(r('PathPrefix /ticket'), { path: '/Tickets/88' }, true).win?.name, 'r0', 'the old way');
  assert.equal(
    resolve(r('Exact /events', 'PathPrefix /events x=1'), { path: '/Events/9' }, true).win?.name,
    'r0',
    'the old way still reads headers',
  );
});

test('every intention changes every dialect, or says that it cannot', () => {
  for (const [name, d] of Object.entries(DIALECTS))
    for (const k of Object.keys(INTENTS)) {
      const engine = name === 'traefik' ? 'traefik' : 'nginx';
      const out = d.render(specFor([k], engine));
      assert.ok(!/undefined|NaN|null/.test(text(out)), text(out));
      assert.ok(out.lines.some((l) => l[1] === k) || out.notes[k], `${name} is silent about ${k}`);
      const plain = d.render(specFor([], engine));
      assert.ok(
        plain.lines.every((l) => l[1] === null) || name === 'traefik',
        `${name} marks lines that belong to nothing`,
      );
    }
});

test('the gateway from a terminal', () => {
  const scn = {
    setup: [
      { do: 'config', door: { engine: 'nginx', weight: 10, next: 'web-nxt' } },
      { do: 'service', name: 'web-next' },
    ],
  };
  const w = start(scn);
  const sh = {};
  const upto = (t) => {
    while (w.t < t) tick(w, scn);
  };
  const go = (c) => {
    const r = exec(w, c, sh);
    for (const a of r.acts || []) act(w, a);
    return r.out;
  };
  upto(30);
  assert.match(go('kubectl describe httproute www'), /ResolvedRefs +False.*web-nxt/);
  assert.match(go('kubectl logs deploy/gateway --tail=20'), / 500 .*tried=-/);
  assert.match(go('kubectl exec deploy/gateway -- nginx -T'), /split_clients/);
  assert.match(go('edit gateway/values.yaml lb.method=fastest'), /one of/);
  go('edit gateway/values.yaml canary.service=web-next route.vip="PathPrefix /vip"');
  assert.match(go('git diff'), /\+route\.vip: PathPrefix \/vip/);
  go('git commit -m "fix the name"');
  go('git push');
  upto(50);
  assert.match(go('kubectl describe httproute www'), /ResolvedRefs +True/);
  assert.match(go('curl -I https://www.nightjar.example/vip/1'), /matched rule: vip/);
  assert.equal(w.gw.codes['500'] || 0, 0);
  go('edit gateway/values.yaml route.site=');
  go('git commit -m "remove the catch-all"');
  go('git push');
  upto(70);
  assert.match(go('curl -I https://www.nightjar.example/'), /404/);
  assert.ok(w.gw.codes['404'] > 0.99);
});
test('a system without a gateway knows nothing about one', () => {
  const w = run({}, [], 5);
  assert.match(exec(w, 'kubectl logs deploy/gateway', {}).out, /NotFound/);
  assert.match(exec(w, 'kubectl get gateways', {}).out, /amazon-alb/);
  assert.ok(!exec(w, 'ls', {}).out.includes('gateway'));
  assert.ok(!('gw.lost' in w.series));
});
test('the numbers on the page are the ones that were measured', () => {
  for (const a of ACCIDENTS) {
    const r = a.rows;
    for (const [who, shown, [k, ...runs]] of r) {
      const m = runs.map((x) => real.proxies[k][x]);
      const v = m.reduce((s, x) => s + (a.id === 'slow' ? x.pods['pod-1'] / x.n : x.bad), 0) / m.length;
      near(shown, v, 0.005, `${a.id}: ${who}`);
    }
    const [n, t] = [r[0][1], r[1][1]];
    assert.equal(a.better, Math.abs(n - t) < 0.02 ? 'same' : n < t ? 'nginx' : 'traefik', a.id);
    assert.ok(byId(a.learn));
  }
  for (const id of CHAPTER) assert.ok(byId(id));
  for (const t of Object.values(RULES)) parseRule('x', t);
});
