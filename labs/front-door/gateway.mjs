// Ask a real Gateway API implementation what it does. Start it first:
//   docker compose -f gateway/compose.yml up -d --wait     then   node gateway.mjs [names]
import http from 'node:http';
import { execFileSync } from 'node:child_process';

const PORT = 9380;
const here = new URL('./gateway/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (...x) => console.log(...x);
const kube = (args, input) =>
  execFileSync('docker', ['compose', 'exec', '-T', 'kube', 'kubectl', ...args], {
    cwd: here,
    input,
    stdio: ['pipe', 'pipe', 'pipe'],
  }).toString();
const apply = (o) =>
  kube(['apply', '-f', '-'], JSON.stringify(Array.isArray(o) ? { apiVersion: 'v1', kind: 'List', items: o } : o));
const ask = (path, { headers = {}, method = 'GET', wait = 9000 } = {}) =>
  new Promise((done) => {
    const t = performance.now();
    const r = http.request({ host: '127.0.0.1', port: PORT, path, method, headers, timeout: wait, agent }, (res) => {
      res.resume();
      res.on('end', () => done({ code: res.statusCode, pod: res.headers['x-pod'] || null, ms: performance.now() - t }));
    });
    r.on('timeout', () => r.destroy());
    r.on('error', () => done({ code: 0, pod: null, ms: performance.now() - t }));
    r.end();
  });
const agent = new http.Agent({ keepAlive: true, maxSockets: 200 });
const many = async (n, path, o) => {
  const out = [];
  for (let i = 0; i < n; i += 25)
    out.push(...(await Promise.all(Array.from({ length: Math.min(25, n - i) }, () => ask(path, o)))));
  const c = {};
  for (const r of out) {
    const k = `${r.code}${r.pod ? ` ${r.pod.replace(/-\d$/, '')}` : ''}`;
    c[k] = (c[k] || 0) + 1;
  }
  return { n, c };
};
const tally = (r) =>
  Object.entries(r.c)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k}: ${((100 * v) / r.n).toFixed(1)}%`)
    .join('   ');
const route = (name, rules, ns = 'tickets') => ({
  apiVersion: 'gateway.networking.k8s.io/v1',
  kind: 'HTTPRoute',
  metadata: { name, namespace: ns },
  spec: { parentRefs: [{ name: 'front', namespace: 'infra' }], rules },
});
const to = (name, weight, namespace) => ({
  name,
  port: 80,
  ...(weight === undefined ? {} : { weight }),
  ...(namespace ? { namespace } : {}),
});
const under = (value, more = {}) => ({ path: { type: 'PathPrefix', value }, ...more });
const status = (name, ns = 'tickets') => {
  const c = JSON.parse(kube(['get', 'httproute', name, '-n', ns, '-o', 'json'])).status?.parents?.[0]?.conditions || [];
  return (
    c.map((x) => `${x.type}=${x.status}${x.reason && x.status === 'False' ? ` (${x.reason})` : ''}`).join(', ') ||
    'no status at all'
  );
};
const be = (i, mode) =>
  new Promise((ok) =>
    http.get({ host: '127.0.0.1', port: 9300 + i, path: `/be?mode=${mode}` }, (r) => {
      r.resume();
      r.on('end', ok);
    }),
  );
const ready = (list) =>
  apply({
    apiVersion: 'discovery.k8s.io/v1',
    kind: 'EndpointSlice',
    metadata: { name: 'catalog-1', namespace: 'tickets', labels: { 'kubernetes.io/service-name': 'catalog' } },
    addressType: 'IPv4',
    ports: [{ port: 8080, protocol: 'TCP' }],
    endpoints: [11, 12, 13].map((n, i) => ({ addresses: [`172.29.80.${n}`], conditions: { ready: list[i] } })),
  });
const plain = () => {
  kube(['delete', 'httproute', '--all', '-A', '--wait=true']);
  apply(route('catalog', [{ matches: [under('/events')], backendRefs: [to('catalog')] }]));
  ready([true, true, true]);
};
const settle = () => sleep(2500);

const LAB = {
  async split() {
    say('\n90% to catalog, which has three pods. 10% to catalog-next, which has one.');
    apply(
      route('catalog', [{ matches: [under('/events')], backendRefs: [to('catalog', 90), to('catalog-next', 10)] }]),
    );
    await settle();
    const r = await many(1000, '/events/7');
    say('  ', tally(r));
    return r;
  },
  async nowhere() {
    say('\nThe same, but the second name has a typo: catalog-nxt.');
    apply(route('catalog', [{ matches: [under('/events')], backendRefs: [to('catalog', 90), to('catalog-nxt', 10)] }]));
    await settle();
    const r = await many(1000, '/events/7');
    say('  ', tally(r));
    say('   the route says:', status('catalog'));
    return r;
  },
  async empty() {
    say('\nEvery catalog pod is not ready.');
    ready([false, false, false]);
    await settle();
    const r = await many(50, '/events/7');
    say('  ', tally(r));
    say('   the route says:', status('catalog'));
    return r;
  },
  async wins() {
    say('\nFour rules could all match /events/7. The most specific one wins, whatever order they were written in.');
    apply([
      route('a-broad', [{ matches: [under('/')], backendRefs: [to('catalog')] }]),
      route('b-prefix', [{ matches: [under('/events')], backendRefs: [to('catalog')] }]),
      route('c-testers', [
        {
          matches: [under('/events', { headers: [{ name: 'x-tester', value: 'yes' }] })],
          backendRefs: [to('catalog-next')],
        },
      ]),
      route('d-exact', [
        { matches: [{ path: { type: 'Exact', value: '/events/9' } }], backendRefs: [to('catalog-next')] },
      ]),
    ]);
    await settle();
    const rows = [
      ['/events/7', {}],
      ['/events/7', { 'x-tester': 'yes' }],
      ['/events/9', {}],
      ['/eventsales', {}],
      ['/EVENTS/7', {}],
    ];
    const out = [];
    for (const [p, h] of rows) {
      const r = await ask(p, { headers: h });
      out.push([p, h, r.code, r.pod]);
      say(`   ${(p + (Object.keys(h).length ? '  with x-tester: yes' : '')).padEnd(36)} ${r.code} ${r.pod || ''}`);
    }
    return out;
  },
  async strangers() {
    say('\nA team the Gateway does not know writes a perfectly valid route.');
    apply([{ apiVersion: 'v1', kind: 'Namespace', metadata: { name: 'marketing' } }]);
    apply(
      route('promo', [{ matches: [under('/promo')], backendRefs: [to('catalog', undefined, 'tickets')] }], 'marketing'),
    );
    await settle();
    const r = await ask('/promo');
    say(`   /promo answers ${r.code}. The route says: ${status('promo', 'marketing')}`);
    kube(['label', 'ns', 'marketing', 'front-door=allowed', '--overwrite']);
    await settle();
    const s = await ask('/promo');
    say(`   Now their namespace may use the door. ${s.code}. The route says: ${status('promo', 'marketing')}`);
    apply({
      apiVersion: 'gateway.networking.k8s.io/v1',
      kind: 'ReferenceGrant',
      metadata: { name: 'let-marketing-in', namespace: 'tickets' },
      spec: {
        from: [{ group: 'gateway.networking.k8s.io', kind: 'HTTPRoute', namespace: 'marketing' }],
        to: [{ group: '', kind: 'Service', name: 'catalog' }],
      },
    });
    await settle();
    const t = await ask('/promo');
    say(
      `   And the tickets team allows its Service to be used. ${t.code}. The route says: ${status('promo', 'marketing')}`,
    );
    kube(['delete', 'ns', 'marketing', '--wait=false']);
    kube(['delete', 'referencegrant', '--all', '-n', 'tickets']);
    return [r.code, s.code, t.code];
  },
  async retry() {
    say('\nOne pod of three answers 500 at once.');
    await be(1, 'fail');
    const a = await many(300, '/events/7');
    say('   as it is:                       ', tally(a));
    apply(
      route('catalog', [
        { matches: [under('/events')], backendRefs: [to('catalog')], retry: { codes: [500, 502, 503], attempts: 2 } },
      ]),
    );
    await settle();
    const b = await many(300, '/events/7');
    say('   with  retry: {codes, attempts: 2}', tally(b));
    const c = await many(300, '/events/7', { method: 'POST' });
    say('   the same, for a POST:           ', tally(c));
    await be(1, 'ok');
    return [a, b, c];
  },
  async patience() {
    say('\nEvery pod hangs, and the route allows 2 s.');
    for (const i of [1, 2, 3]) await be(i, 'hang');
    apply(
      route('catalog', [{ matches: [under('/events')], backendRefs: [to('catalog')], timeouts: { request: '2s' } }]),
    );
    await settle();
    const r = await ask('/events/7');
    say(`   ${r.code || 'no answer'} after ${(r.ms / 1000).toFixed(1)} s`);
    for (const i of [1, 2, 3]) await be(i, 'ok');
    return r;
  },
  async lag() {
    say('\nA pod is marked "not ready". How long until the proxy stops sending visitors to it?');
    let last = 0;
    let stop = false;
    const t0 = performance.now();
    const go = (async () => {
      while (!stop) {
        const r = await Promise.all(Array.from({ length: 6 }, () => ask('/events/7')));
        if (r.some((x) => x.pod === 'catalog-1')) last = performance.now() - t0;
      }
    })();
    const a = performance.now();
    ready([false, true, true]);
    const wrote = performance.now() - a;
    await sleep(4000);
    stop = true;
    await go;
    say(
      `   the last visitor reached it ${Math.max(0, Math.round(last - wrote))} ms after the API server had accepted the change`,
    );
    return last - wrote;
  },
};
kube(['apply', '--server-side', '-f', '/manifests/00-gateway-api.yaml']);
kube(['apply', '-f', '/manifests/10-platform.yaml', '-f', '/manifests/20-pods.yaml']);
const want = process.argv.slice(2).filter((x) => LAB[x]);
const results = {};
for (const k of want.length ? want : Object.keys(LAB)) {
  plain();
  await settle();
  results[k] = await LAB[k]();
}
plain();
if (process.env.JSON_OUT)
  (await import('node:fs')).writeFileSync(process.env.JSON_OUT, JSON.stringify(results, null, 1));
agent.destroy();
say('');
