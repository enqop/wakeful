// One intention, written the four ways you will meet it. Each line is
// [text, which intention it serves]. The same functions print the gateway's
// configuration in the terminal and on the "front door" page, and
// `node labs/front-door/check-dialects.mjs` feeds every combination to the
// real NGINX, the real Traefik and a real Kubernetes API.

import { rulesOf } from '../engine/door.js';

const LB = {
  nginx: { least: 'least_conn', two: 'random two least_conn' },
  traefik: { least: 'p2c', two: 'p2c' },
  ingress: { least: 'ewma', two: 'ewma' },
};
const host = 'www.nightjar.example';
/** Which intentions a rule serves: a header match is for testers, everything else is plain routing. */
const why = (r) => (r.headers.length ? 'testers' : r.to !== 'web' ? 'path' : null);
/** Every Service that is not web, with an address to show and the intention that brought it in. */
const others = (s) => {
  const m = new Map();
  if (s.weight > 0) m.set(s.next, 'split');
  for (const r of rulesOf(s)) if (r.to !== 'web' && !m.has(r.to)) m.set(r.to, why(r));
  return [...m].map(([name, k], i) => [name, k, `10.0.3.${7 + i}`]);
};
/** Most specific first, as NGINX and Traefik need it spelled out where Gateway API does it for you. */
const sorted = (spec) =>
  rulesOf(spec).sort(
    (a, b) =>
      (b.type === 'Exact') - (a.type === 'Exact') ||
      b.path.length - a.path.length ||
      b.headers.length - a.headers.length ||
      (a.name < b.name ? -1 : 1),
  );

function nginx(s, { pods = ['10.0.1.12', '10.0.2.31'] } = {}) {
  const w = s.weight > 0;
  const L = [];
  const add = (t, k = null) => L.push([t, k]);
  const R = sorted(s);
  const testers = R.filter((r) => r.headers.length);
  const plain = R.filter((r) => !r.headers.length);
  add('upstream web {');
  if (LB.nginx[s.lb]) add(`    ${LB.nginx[s.lb]};`, 'least');
  for (const p of pods)
    add(`    server ${p}:8080${s.eject === 10 ? '' : s.eject ? ` fail_timeout=${s.eject}s` : ' max_fails=0'};`);
  add('}');
  for (const [n, k, ip] of others(s)) add(`upstream ${n} { server ${ip}:8080; }`, k);
  if (w) {
    add(`split_clients $request_id $share { ${s.weight}% ${s.next}; * web; }`, 'split');
  }
  if (testers.length)
    for (const [k, v] of testers[0].headers) {
      add(
        `map $http_${k.replaceAll('-', '_')} $to { ${v} ${testers[0].to}; default ${w ? '$share' : 'web'}; }`,
        'testers',
      );
    }
  const to = testers.length ? '$to' : w ? '$share' : 'web';
  add('server {');
  add('    listen 80;');
  add(`    server_name ${host};`);
  add(`    proxy_connect_timeout ${s.connect}s;`, s.connect === 60 ? null : 'timeout');
  add(`    proxy_read_timeout ${s.timeout || 86400}s;`, s.timeout === 60 ? null : 'timeout');
  const cond = [
    'error',
    'timeout',
    ...(s.on5xx ? ['http_500', 'http_502', 'http_503'] : []),
    ...(s.posts ? ['non_idempotent'] : []),
  ];
  if (!s.tries) add('    proxy_next_upstream off;', 'retry');
  else {
    add(`    proxy_next_upstream ${cond.join(' ')};`, s.on5xx || s.posts ? 'retry' : null);
    if (s.on5xx) add(`    proxy_next_upstream_tries ${s.tries + 1};`, 'retry');
  }
  for (const r of plain) {
    add(`    location ${s.loose ? `~* "^${r.path}"` : r.type === 'Exact' ? `= ${r.path}` : r.path} {`, why(r));
    if (r.method) add(`        limit_except ${r.method} { deny all; }`);
    add(
      `        proxy_pass http://${r.to !== 'web' ? r.to : to};`,
      r.to === 'web' && to !== 'web' ? (testers.length ? 'testers' : 'split') : why(r),
    );
    add('    }', why(r));
  }
  add('}');
  const notes = {};
  const has = (f) => R.some(f);
  if (has((r) => r.type !== 'Exact' && r.path !== '/'))
    notes.path =
      'NGINX compares letters: `/artists` also covers `/artistsale`. Gateway API compares whole segments, and it does not.';
  if (s.timeout !== 60)
    notes.timeout =
      '`proxy_read_timeout` is the longest **silence**, not the longest request. A pod that drips one byte a second never hits it.';
  if (s.on5xx && !s.posts)
    notes.retry =
      'Only for requests that are safe to repeat. A POST is not sent twice unless you add `non_idempotent`.';
  return { lines: L, notes };
}

function traefik(s, { pods = ['10.0.1.12', '10.0.2.31'] } = {}) {
  const w = s.weight > 0;
  const L = [];
  const add = (t, k = null) => L.push([t, k]);
  const R = sorted(s);
  const retry = s.tries > 0;
  const time = s.connect !== 30 || s.timeout;
  const mw = retry ? ', middlewares: [again]' : '';
  add('http:');
  add('  routers:');
  for (const r of R)
    add(
      `    ${r.name}: { rule: "Host(\`${host}\`) && ${r.type === 'Exact' ? 'Path' : 'PathPrefix'}(\`${r.path}\`)${r.method ? ` && Method(\`${r.method}\`)` : ''}${r.headers.map(([k, v]) => ` && Header(\`${k}\`, \`${v}\`)`).join('')}", service: ${r.to === 'web' && w ? 'web-split' : r.to}${mw} }`,
      why(r) || (r.to === 'web' && w ? 'split' : retry ? 'retry' : null),
    );
  if (retry) {
    add('  middlewares:', 'retry');
    add(
      `    again: { retry: { attempts: ${s.tries + 1}${s.on5xx ? ', status: ["500", "502-503"]' : ''}${s.posts ? ', retryNonIdempotentMethod: true' : ''} } }`,
      'retry',
    );
  }
  add('  services:');
  if (w) {
    add('    web-split:', 'split');
    add(
      `      weighted: { services: [{ name: web, weight: ${100 - s.weight} }, { name: ${s.next}, weight: ${s.weight} }] }`,
      'split',
    );
  }
  add('    web:');
  add('      loadBalancer:');
  if (LB.traefik[s.lb]) add(`        strategy: ${LB.traefik[s.lb]}`, 'least');
  if (time) add('        serversTransport: impatient', 'timeout');
  add(`        servers: [${pods.map((p) => `{ url: "http://${p}:8080" }`).join(', ')}]`);
  for (const [n, k, ip] of others(s)) add(`    ${n}: { loadBalancer: { servers: [{ url: "http://${ip}:8080" }] } }`, k);
  if (time) {
    add('  serversTransports:', 'timeout');
    add(
      `    impatient: { forwardingTimeouts: { dialTimeout: ${s.connect}s, responseHeaderTimeout: ${s.timeout}s } }`,
      'timeout',
    );
  }
  const notes = {};
  if (R.some((r) => r.type !== 'Exact' && r.path !== '/'))
    notes.path =
      'Traefik compares letters: `/artists` also covers `/artistsale`. Traefik reading an HTTPRoute does not.';
  if (retry && s.on5xx) notes.retry = 'Without `status`, retry only covers connections that could not be made.';
  if (s.lb === 'least')
    notes.least =
      'There is no "fewest in progress of all". `p2c` picks two pods at random and takes the less busy one, which is nearly as good.';
  return { lines: L, notes };
}

function gateway(s, { cls = s.engine } = {}) {
  const w = s.weight > 0;
  const L = [];
  const add = (t, k = null) => L.push([t, k]);
  add('apiVersion: gateway.networking.k8s.io/v1');
  add('kind: HTTPRoute');
  add('metadata: { name: www, namespace: default }');
  add('spec:');
  add('  parentRefs: [{ name: public, namespace: gateway }]');
  add(`  hostnames: [${host}]`);
  add('  rules:');
  for (const r of rulesOf(s)) {
    const m = `path: { type: ${r.type}, value: ${r.path} }${r.method ? `, method: ${r.method}` : ''}${r.headers.length ? `, headers: [${r.headers.map(([k, v]) => `{ name: ${k}, value: "${v}" }`).join(', ')}]` : ''}`;
    add(`    - matches: [{ ${m} }]`, why(r));
    if (s.timeout && s.timeout !== 60)
      add(`      timeouts: { request: ${s.timeout < 1 ? `${s.timeout * 1000}ms` : `${s.timeout}s`} }`, 'timeout');
    if (s.on5xx && s.tries) add(`      retry: { codes: [500, 502, 503], attempts: ${s.tries} }`, 'retry');
    if (r.to === 'web' && w) {
      add('      backendRefs:', 'split');
      add(`        - { name: web, port: 80, weight: ${100 - s.weight} }`, 'split');
      add(`        - { name: ${s.next}, port: 80, weight: ${s.weight} }`, 'split');
    } else add(`      backendRefs: [{ name: ${r.to}, port: 80 }]`, why(r));
  }
  const notes = {};
  if (s.lb !== 'turn')
    notes.least =
      'Cannot be said. How a pod is picked is not part of Gateway API, so it goes into an object that belongs to your proxy.';
  if (s.on5xx && s.tries)
    notes.retry =
      'In the standard since version 1.7, December 2026. Traefik obeys it from 3.8 on. NGINX Gateway Fabric and the AWS load balancer do not.';
  if (s.timeout && s.timeout !== 60)
    notes.timeout =
      'Not every gateway obeys this. Traefik does from 3.8 on. NGINX Gateway Fabric accepts the line and ignores it.';
  return { lines: L, notes, cls };
}

function ingress(s) {
  const w = s.weight > 0;
  const L = [];
  const add = (t, k = null) => L.push([t, k]);
  const N = 'nginx.ingress.kubernetes.io';
  const R = sorted(s);
  const plain = R.filter((r) => !r.headers.length);
  const testers = R.filter((r) => r.headers.length);
  const one = (name, notes, rules, k) => {
    add('apiVersion: networking.k8s.io/v1', k);
    add('kind: Ingress', k);
    add('metadata:', k);
    add(`  name: ${name}`, k);
    if (notes.length) {
      add('  annotations:', notes.every((n) => n[2] === notes[0][2]) ? notes[0][2] : k);
      for (const [a, v, z] of notes) add(`    ${N}/${a}: "${v}"`, z);
    }
    add('spec:', k);
    add('  ingressClassName: nginx', k);
    add('  rules:', k);
    add(`    - host: ${host}`, k);
    add('      http:', k);
    add('        paths:', k);
    for (const r of rules)
      add(
        `          - { path: ${r.path}, pathType: ${r.type === 'Exact' ? 'Exact' : 'Prefix'}, backend: { service: { name: ${r.to}, port: { number: 80 } } } }`,
        k || why(r),
      );
  };
  one(
    'www',
    [
      ...(LB.ingress[s.lb] ? [['load-balance', LB.ingress[s.lb], 'least']] : []),
      ...(s.timeout && s.timeout !== 60
        ? [['proxy-read-timeout', String(Math.max(1, Math.round(s.timeout))), 'timeout']]
        : []),
      ...(s.on5xx
        ? [
            ['proxy-next-upstream', 'error timeout http_500 http_502 http_503', 'retry'],
            ['proxy-next-upstream-tries', String(s.tries + 1), 'retry'],
          ]
        : []),
    ],
    plain,
    null,
  );
  const canary = [
    ...(testers.length
      ? [
          ['canary-by-header', testers[0].headers[0][0], 'testers'],
          ['canary-by-header-value', testers[0].headers[0][1], 'testers'],
        ]
      : []),
    ...(w ? [['canary-weight', String(s.weight), 'split']] : []),
  ];
  if (canary.length) {
    add('---', w ? 'split' : 'testers');
    one(
      'www-canary',
      [['canary', 'true', w ? 'split' : 'testers'], ...canary],
      [{ path: '/', type: 'PathPrefix', to: testers[0]?.to || s.next }],
      w ? 'split' : 'testers',
    );
  }
  const notes = {};
  if (canary.length)
    notes[w ? 'split' : 'testers'] =
      'A second object that repeats the first, plus annotations. Two objects have to agree, and nothing checks that they do.';
  if (s.timeout && s.timeout !== 60)
    notes.timeout = 'A string. Misspell the name and it is accepted, and does nothing.';
  return { lines: L, notes };
}

export const DIALECTS = {
  gateway: {
    name: 'Gateway API',
    kind: 'a way of saying it',
    render: gateway,
    line: 'Kubernetes objects with real fields. Any of a dozen proxies can read them.',
  },
  nginx: {
    name: 'NGINX',
    kind: 'a proxy',
    render: nginx,
    line: 'A file. NGINX reads it when it starts, and again when told to reload.',
  },
  traefik: {
    name: 'Traefik',
    kind: 'a proxy',
    render: traefik,
    line: 'Routers, middlewares, services. Traefik watches the source and changes its mind while running.',
  },
  ingress: {
    name: 'Ingress, the old way',
    kind: 'a way of saying it',
    render: ingress,
    line: 'A small standard object. Everything it cannot say went into annotations: strings that only one controller understands.',
  },
};
export const text = (r) => r.lines.map((x) => x[0]).join('\n');
