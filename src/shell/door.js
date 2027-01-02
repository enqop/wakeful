// The gateway, seen from a terminal: its objects, its log, its configuration.

import { podsOf, rulesOf, resolve, parseRule, shown, DOOR_LABEL } from '../engine/index.js';
import { noise } from '../engine/math.js';
import { integer } from './args.js';
import { DIALECTS, text } from '../content/dialects.js';
import { age, table, clock, podIp } from './format.js';

export const FILE = 'gateway/values.yaml';
const NAME = { nginx: 'nginx', traefik: 'traefik' };
const KNOWN = ['web', 'catalog', 'checkout'];
export const showDoor = (d) =>
  [
    ...Object.entries(DOOR_LABEL)
      .filter(([k]) => d[k] !== undefined)
      .map(([k, v]) => `${v}: ${shown(d, k)}`),
    ...Object.keys(d)
      .filter((k) => k.startsWith('route.'))
      .map((k) => `${k}: ${d[k]}`),
  ].join('\n');
export const doorDiff = (a, b) => {
  const out = [];
  if (!a && !b) return out;
  for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})]))
    if (a?.[k] !== b?.[k]) out.push([FILE, DOOR_LABEL[k] || k, shown(a, k), shown(b, k)]);
  return out;
};
const KEY = Object.fromEntries(Object.entries(DOOR_LABEL).map(([k, v]) => [v.toLowerCase(), k]));

/** `edit gateway/values.yaml key=value`. Returns the key and checked value, or throws the reason. */
export function doorEdit(w, k, raw) {
  const now = w.git.work.door;
  if (/^route\.[\w-]+$/.test(k)) {
    if (raw) parseRule(k.slice(6), raw);
    return [k, raw, now[k] ?? '(none)'];
  }
  const key = KEY[k.toLowerCase()] || (k in DOOR_LABEL ? k : null);
  if (!key)
    throw new Error(
      `No key "${k}" in ${FILE}. See: cat ${FILE}\nA new rule is a new key: edit ${FILE} route.artists="PathPrefix /artists"`,
    );
  if (key === 'loose')
    throw new Error(
      'HTTPRoute has no such field. It was an ingress-nginx annotation. In Gateway API, write a rule for each path.',
    );
  const was = now[key];
  const v = typeof was === 'number' ? parseFloat(raw) : typeof was === 'boolean' ? raw === 'true' : raw;
  if (typeof was === 'number' && !(v >= 0)) throw new Error(`${k} is a number, for example ${was}`);
  if (typeof was === 'boolean' && !/^(true|false)$/.test(raw)) throw new Error(`${k} is true or false`);
  if (key === 'lb' && !['turn', 'least', 'two'].includes(v))
    throw new Error(
      'lb.method is one of: turn (round robin), least (fewest requests in progress), two (the less busy of two at random)',
    );
  if (key === 'engine' && !NAME[v]) throw new Error('gatewayClassName is nginx or traefik');
  return [key, v, was];
}

const refs = (w, spec) =>
  [...new Set([...rulesOf(spec).map((r) => r.to), ...(spec.weight > 0 ? [spec.next] : [])])].filter(
    (n) => !KNOWN.includes(n) && !w.services[n],
  );
/** One line of an access log, as this proxy would write it. */
function line(w, t, i, h, code404) {
  const G = w.gw;
  const buy = w.users.checkoutShare;
  const good = G.hit.filter((x) => x.kind === 'ok' && w.pods.includes(x.p));
  const roll = (k) => noise(w.seed, k, t * 31 + i * 7);
  const sec = (x) => (x / 1000).toFixed(3);
  const addr = (x) => `${x.p ? podIp(w, x.p) : '-'}:8080`;
  const no = 1000 + Math.floor(roll('ev') * 8999);
  const all = w.users.paths || [
    ['/events/1041', 1 - buy],
    ['/orders', buy, 'POST'],
  ];
  const pool = all.filter(([p]) => G.missed.includes(p) === (code404 === '404'));
  let pick = roll('pa') * pool.reduce((s, p) => s + p[1], 0);
  let q = pool[0];
  for (const p of pool) {
    if (pick < p[1]) {
      q = p;
      break;
    }
    pick -= p[1];
  }
  const path = q[0].replace('1041', no);
  const m = q[2] || 'GET';
  const took = Math.max(1, (path === '/orders' ? 330 : w.flow.web.p50) * (0.7 + roll('tk') * 0.7));
  let code = code404 || h.code;
  let tried = '-';
  let said = '-';
  let time = '-';
  if (h) {
    tried = addr(h);
    said = code === 'none' ? '-' : code;
    const limit = 1000 * (G.spec.timeout || G.spec.connect);
    time =
      h.kind === 'ok'
        ? sec(took)
        : h.kind === 'slow'
          ? sec(2500)
          : code === 'none'
            ? '8.000'
            : code === '504'
              ? sec(limit)
              : sec(1 + roll('f') * 2);
    if (h.saved && good.length && !(m === 'POST' && h.kind !== 'down' && !G.spec.posts)) {
      tried += `, ${addr(good[i % good.length])}`;
      said += ', 200';
      time += `, ${sec(took)}`;
      code = '200';
    }
    if (code === 'none') code = '499';
  }
  if (G.spec.engine === 'nginx') return `${clock(t)} ${code} ${m} ${path}  tried=${tried}  said=${said}  took=${time}`;
  return `${clock(t)} "${m} ${path} HTTP/1.1" ${code} "www@kubernetesgateway" ${h ? `"http://${tried.split(', ').at(-1)}"` : '"-"'} ${h ? Math.round(1000 * parseFloat(time.split(', ').at(-1))) : 0}ms`;
}
/** The newest lines. Without --tail, the failures of the last ten minutes come first. */
function log(w, n) {
  const G = w.gw;
  const rps = w.user.rps || 1;
  const tail = n ?? 16;
  const kinds = [
    ...G.hit
      .filter((h) => h.rps > 0 && (!w.users.paths || G.missed.length < w.users.paths.length))
      .map((h) => ({ x: h.rps, h })),
    ...['404', '500', '503']
      .map((c) => ({
        x: (G.codes[c] || 0) * rps - G.hit.filter((h) => h.code === c && !h.saved).reduce((s, h) => s + h.rps, 0),
        c,
      }))
      .filter((k) => k.x > 0.01),
  ];
  const total = kinds.reduce((s, k) => s + k.x, 0);
  if (!kinds.length) return '(no requests)';
  const rare = kinds.filter((c) => c.h?.kind !== 'ok').sort((a, b) => b.x - a.x)[0];
  const out = [];
  if (n === null) {
    const old = G.past.filter((x) => x.t > w.t - 600 && x.t < w.t - 3).slice(-14);
    for (const [i, x] of old.entries()) out.push(line(w, x.t, i, x));
    if (old.length) out.push('...');
  }
  for (let i = 0; i < tail; i++) {
    const t = w.t - Math.floor((tail - 1 - i) / 6) - 1;
    let pick = noise(w.seed, 'door', t * 31 + i) * total;
    let k = kinds[0];
    for (const c of kinds) {
      if (pick < c.x) {
        k = c;
        break;
      }
      pick -= c.x;
    }
    if (i === tail - 2 && rare) k = rare; // whatever is going wrong right now shows up at least once
    out.push(line(w, t, i, k.h, k.c));
  }
  return out.join('\n');
}

/** kubectl, for everything that belongs to the gateway. Returns null when it is about something else. */
export function doorKubectl(w, cmd, args, tail) {
  // rollout restart deploy/gateway: there the thing itself comes second
  const [a, b = ''] = cmd === 'rollout' ? args.slice(1) : args;
  const what = (a || '').split('/');
  const kind = {
    gatewayclass: 'class',
    gatewayclasses: 'class',
    gateway: 'gateway',
    gateways: 'gateway',
    gtw: 'gateway',
    httproute: 'route',
    httproutes: 'route',
  }[what[0]];
  const G = w.gw;
  const D = G?.spec;
  const mine =
    /^(deploy|deployment|deployments)\/gateway$/.test(a || '') || (/^deploy/.test(a || '') && b === 'gateway');
  if (mine && !G)
    throw new Error(
      'Error from server (NotFound): deployments.apps "gateway" not found. The AWS load balancer sends visitors straight to the web pods here.',
    );
  if (mine && cmd === 'logs') {
    const n = tail === undefined ? null : integer('tail', tail);
    return n === 0 ? '' : log(w, n === null ? null : n < 0 ? 60 : Math.min(60, n));
  }
  if (mine && cmd === 'exec') {
    const pods = podsOf(w, 'web')
      .filter((p) => p.ready)
      .map((p) => podIp(w, p));
    return text(DIALECTS[D.engine].render(D, { pods }));
  }
  if (mine && cmd === 'rollout')
    return 'deployment.apps/gateway: nothing to do. Its settings come from gateway/values.yaml in git.';
  if (mine)
    return `Name:       gateway\nNamespace:  gateway\nReplicas:   2 desired | 2 available\nImage:      ${D.engine === 'nginx' ? 'nginx:1.30.9' : 'traefik:v3.8.3'}\nReads:      Gateway/public, HTTPRoute/www\n\nUseful: kubectl logs deploy/gateway · kubectl exec deploy/gateway -- ${D.engine === 'nginx' ? 'nginx -T' : 'cat /etc/traefik/dynamic.yml'}`;
  if (!kind || !['get', 'describe'].includes(cmd)) return null;
  if (kind === 'class')
    return table(
      ['NAME', 'CONTROLLER', 'ACCEPTED'],
      [
        G
          ? [
              D.engine,
              D.engine === 'nginx' ? 'gateway.nginx.org/nginx-gateway-controller' : 'traefik.io/gateway-controller',
              'True',
            ]
          : ['amazon-alb', 'gateway.k8s.aws/alb', 'True'],
      ],
    );
  if (!G) return null;
  if (kind === 'gateway')
    return cmd === 'get'
      ? table(
          ['NAME', 'CLASS', 'ADDRESS', 'PROGRAMMED'],
          [['public', D.engine, 'k8s-gateway-41b7.elb.us-east-1.amazonaws.com', 'True']],
        )
      : `Name:          public\nNamespace:     gateway\nClass:         ${D.engine}\nListeners:     https, port 443, hostname www.nightjar.example\nAllowed routes: namespace default\nAttached routes: 1\nConditions:\n  Accepted     True\n  Programmed   True`;
  const lost = refs(w, D);
  const R = rulesOf(D);
  if (cmd === 'get')
    return table(
      ['NAME', 'HOSTNAMES', 'PARENT', 'RULES'],
      [['www', '["www.nightjar.example"]', 'gateway/public', R.length]],
    );
  return `Name:       www\nHostnames:  www.nightjar.example\nParent:     Gateway/public (namespace gateway)\nRules:\n${table(
    ['  NAME', 'MATCHES', 'GOES TO'],
    R.map((r) => [
      `  ${r.name}`,
      `${r.type} ${r.path}${r.method ? ` ${r.method}` : ''}${r.headers.map(([k, v]) => ` ${k}=${v}`).join('')}`,
      r.to === 'web' && D.weight > 0 ? `web (${100 - D.weight}%), ${D.next} (${D.weight}%)` : r.to,
    ]),
  )}\nConditions:\n  Accepted      True\n  ResolvedRefs  ${lost.length ? `False   BackendNotFound: Service "${lost[0]}" not found` : 'True'}\nEvents:\n${
    w.events
      .filter((e) => e.obj === 'application/gateway')
      .slice(-4)
      .map((e) => `  ${age(w.t - e.t)}  ${e.reason}  ${e.msg}`)
      .join('\n') || '  <none>'
  }`;
}
/** What the gateway answers to one curl. */
export function doorCurl(w, path, method, headers) {
  const { win, why } = resolve(rulesOf(w.gw.spec), { path, method, headers }, w.gw.spec.loose);
  if (!win) return { code: 404, why };
  if (!KNOWN.includes(win.to) && !w.services[win.to])
    return { code: 500, why: `rule "${win.name}" points at a Service that does not exist` };
  return { code: null, rule: win.name };
}
