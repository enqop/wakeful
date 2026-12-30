// The gateway: a reverse proxy inside the cluster, in front of web.
//
// The same few settings describe NGINX, Traefik and anything else that speaks
// Gateway API. What differs is what each does when nobody has set them. Those
// defaults, and the arithmetic below, are checked against the real programs:
// see labs/front-door and test/door.test.mjs.

import { clamp, noise } from './math.js';
import { nodeOf, specOf } from './cluster.js';

/** What you get if you only say "send this to that". Seconds, and numbers of tries. */
export const PROXIES = {
  nginx: { engine: 'nginx', lb: 'turn', tries: 3, on5xx: false, posts: false, eject: 10, connect: 60, timeout: 60 },
  traefik: { engine: 'traefik', lb: 'turn', tries: 0, on5xx: false, posts: false, eject: 0, connect: 30, timeout: 0 },
};
export const DOOR_LABEL = {
  engine: 'gatewayClassName',
  lb: 'lb.method',
  tries: 'retry.attempts',
  on5xx: 'retry.on5xx',
  posts: 'retry.nonIdempotent',
  eject: 'lb.failTimeoutSeconds',
  loose: 'ingress.useRegex',
  connect: 'timeouts.connectSeconds',
  timeout: 'timeouts.requestSeconds',
  next: 'canary.service',
  weight: 'canary.weight',
};
/** A setting as a person would read it. */
export const shown = (spec, k) => {
  const v = spec?.[k];
  return v === undefined || v === null || v === '' ? '(none)' : k === 'engine' && spec.loose ? 'ingress-nginx' : v;
};
/** A new gateway, before it has seen any traffic. */
export const newDoor = (spec) => ({
  spec: { next: 'web-next', weight: 0, 'route.site': 'PathPrefix /', ...spec },
  out: {},
  sus: {},
  ghosts: [],
  hit: [],
  past: [],
  lag: 1,
});

// --- which rule gets the request? --------------------------------------------

/** "PathPrefix /events POST x-tester=yes -> web-next" */
export function parseRule(name, text) {
  const [left, to] = String(text)
    .split('->')
    .map((s) => s.trim());
  const [type, path, ...rest] = left.split(/\s+/);
  if (!['Exact', 'PathPrefix'].includes(type) || !path?.startsWith('/'))
    throw new Error(
      `"${text}" is not a rule. Write: PathPrefix /events   or   Exact /orders POST   or   PathPrefix /events x-tester=yes -> web-next`,
    );
  const method = rest.find((x) => /^[A-Z]+$/.test(x)) || null;
  const headers = rest.filter((x) => x.includes('=')).map((x) => x.split('='));
  return {
    name,
    type,
    path: path.length > 1 && type === 'PathPrefix' ? path.replace(/\/+$/, '') || '/' : path,
    method,
    headers,
    to: to || 'web',
  };
}
export const rulesOf = (spec) =>
  Object.keys(spec)
    .filter((k) => k.startsWith('route.') && spec[k])
    .map((k) => parseRule(k.slice(6), spec[k]));

/** Path prefixes match whole segments: /events covers /events/7 and not /eventsale. Case matters. */
const fits = (r, q, loose) => {
  // ingress-nginx with use-regex: every path becomes a pattern. Capital letters do not matter, and /ticket also covers /tickets/88.
  const path = loose
    ? q.path.toLowerCase().startsWith(r.path.toLowerCase())
    : r.type === 'Exact'
      ? q.path === r.path
      : r.path === '/' || q.path === r.path || q.path.startsWith(`${r.path}/`);
  if (!path && loose) return 'the path differs';
  if (!path)
    return r.path.toLowerCase() !== r.path || q.path.toLowerCase() !== q.path
      ? (
          r.type === 'Exact'
            ? q.path.toLowerCase() === r.path.toLowerCase()
            : q.path.toLowerCase().startsWith(r.path.toLowerCase())
        )
        ? 'capital letters count'
        : 'the path differs'
      : r.type === 'Exact' && q.path.replace(/\/$/, '') === r.path.replace(/\/$/, '')
        ? 'the slash at the end counts'
        : 'the path differs';
  if (r.method && r.method !== q.method) return `only for ${r.method}`;
  for (const [k, v] of r.headers) if (q.headers?.[k] !== v) return `needs the header ${k}: ${v}`;
  return null;
};
/** Gateway API's order: exact path, longest prefix, method, most headers, then the first by name. */
const rank = (a, b) => {
  const steps = [
    [(r) => (r.type === 'Exact' ? 1 : 0), 'an exact path beats a prefix'],
    [(r) => r.path.length, 'the longer path wins'],
    [(r) => (r.method ? 1 : 0), 'naming a method wins'],
    [(r) => r.headers.length, 'asking for more headers wins'],
  ];
  for (const [f, why] of steps) if (f(a) !== f(b)) return [f(b) - f(a), why];
  return [a.name < b.name ? -1 : 1, 'a tie: the older route wins, here the first by name'];
};
/** Who gets this request, and why not the others? */
export function resolve(rules, q, loose = false) {
  if (loose) rules = rules.map((r) => ({ ...r, type: 'PathPrefix' }));
  const req = { method: 'GET', headers: {}, ...q };
  const seen = rules.map((r) => ({ r, no: fits(r, req, loose) }));
  const ok = seen.filter((x) => !x.no).sort((a, b) => rank(a.r, b.r)[0]);
  const win = ok[0]?.r || null;
  return {
    win,
    why:
      ok.length > 1
        ? rank(ok[0].r, ok[1].r)[1]
        : win
          ? 'the only rule that matches'
          : 'no rule matches, so the gateway answers 404',
    trace: seen.map((x) => ({
      name: x.r.name,
      no: x.no || (x.r === win ? null : `matches, but ${rank(win, x.r)[1]}`),
      won: x.r === win,
    })),
  };
}

// --- which pod gets it? --------------------------------------------------------

/**
 * The share of requests each kind of pod receives. `kinds` counts pods by how
 * long they hold a request: { ok, quick (fail at once), slow }. Seconds.
 *
 * "Fewest requests in progress" sounds wise. A pod that fails in a millisecond
 * never has any in progress, so it always looks like the best choice.
 */
export function shares(lb, { ok, quick = 0, slow = 0 }, rps, hold, slowHold = 1) {
  const n = ok + quick + slow;
  if (!n) return { ok: 0, quick: 0, slow: 0 };
  const even = 1 / n;
  if (lb === 'turn' || n < 2 || (!quick && !slow)) return { ok: ok * even, quick: quick * even, slow: slow * even };
  const lvl = (rps * hold) / Math.max(1, ok) + (lb === 'two' ? 2.4 : 1.3); // requests in progress at each healthy pod
  const s = slow ? slow * Math.min(even, lvl / slowHold / Math.max(1, rps)) : 0;
  if (!quick) return { ok: 1 - s, quick: 0, slow: s };
  if (lb === 'two') {
    const pairs = (n * (n - 1)) / 2;
    const without = ((n - quick) * (n - quick - 1)) / 2;
    const q = 1 - without / pairs;
    return { ok: 1 - q - s * (1 - q), quick: q, slow: s * (1 - q) };
  }
  // A healthy pod only gets a request when it has none, and then it shares the draw.
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const idle = (lo + hi) / 2;
    const r = (rps * idle) / (quick + 1 + Math.max(0, ok - 1) * idle);
    if (1 - r * hold > idle) lo = idle;
    else hi = idle;
  }
  const idle = (lo + hi) / 2;
  const each = idle / (quick + 1 + Math.max(0, ok - 1) * idle);
  const o = Math.min(ok / n, ok * each);
  return { ok: o * (1 - s), quick: 1 - o - s * (1 - o), slow: s };
}

const PATIENCE = 8; // seconds before a visitor closes the page

/** One second at the door. Returns what reaches the healthy web pods and what is lost on the way. */
export function stepDoor(w, rps, hold) {
  const G = w.gw;
  const D = G.spec;
  const t = w.t;
  const codes = {};
  const lost = { get: 0, post: 0 };
  const late = [];
  let quickLost = 0;
  let gaveUp = 0;
  const lose = (code, share, get = 1, post = 1) => {
    const buy = w.users.checkoutShare;
    const x = share * (get * (1 - buy) + post * buy);
    lost.get += share * get;
    lost.post += share * post;
    codes[code] = (codes[code] || 0) + x;
    if (code === 'none') gaveUp += x;
    else quickLost += x;
  };

  // 1. The rules. A path nobody wrote a rule for is a 404.
  const rules = rulesOf(D);
  let main = 1;
  const missed = [];
  const paths = w.users.paths || [['/events/1041', 1]];
  const total = paths.reduce((s, p) => s + p[1], 0);
  for (const [path, x, method = 'GET'] of paths) {
    const { win } = resolve(rules, { path, method }, D.loose);
    if (!win) {
      lose('404', x / total);
      main -= x / total;
      missed.push(path);
    }
  }
  // 2. The split. A share sent to a Service that does not exist is a share of errors, not a share that falls back.
  const c = main * clamp(D.weight / 100);
  const S = w.services?.[D.next];
  if (c > 0) {
    if (!S) lose('500', c);
    else if (!S.ready) lose('503', c);
    else if (S.err) lose('500', c * S.err);
    main -= c;
  }

  // 3. The pods, as the gateway believes them to be.
  G.ghosts = G.ghosts.filter((g) => t < g.at + G.lag);
  const list = w.pods
    .filter((p) => p.app === 'web' && p.ready && p.node !== null)
    .map((p) => ({
      id: p.id,
      p,
      kind:
        nodeOf(w, p).deadAt !== null
          ? 'gone'
          : p.ill || (p.started === null || t - p.started < specOf(w, p).startup ? 'down' : 'ok'),
    }));
  for (const g of G.ghosts) list.push({ id: g.id, kind: t >= g.at + g.pre ? 'down' : 'ok', ghost: g.name, p: g.p });
  for (const k in G.out) if (G.out[k] <= t) delete G.out[k];
  const use = list.some((x) => !G.out[x.id]) ? list.filter((x) => !G.out[x.id]) : list;
  const of = (...ks) => use.filter((x) => ks.includes(x.kind));
  const arr = rps * main;
  const done = { ok: 0, slow: 0 };
  if (!list.length) lose('503', main);
  else if (main > 0) {
    const nOk = of('ok').length;
    const slowS = (of('slow')[0]?.p.slowMs || 2500) / 1000;
    const wait = (x) => (x.kind === 'gone' ? D.connect : D.timeout || Infinity);
    const share = shares(
      D.lb,
      { ok: nOk, quick: of('down', 'fail', 'reset').length, slow: of('slow').length + of('gone', 'hang').length },
      arr,
      hold,
      of('gone', 'hang').length ? PATIENCE : slowS,
    );
    const each = (x) =>
      x.kind === 'ok'
        ? share.ok / nOk
        : ['down', 'fail', 'reset'].includes(x.kind)
          ? share.quick / of('down', 'fail', 'reset').length
          : share.slow / (of('slow').length + of('gone', 'hang').length);
    let back = 0; // requests that get a second chance at a healthy pod
    for (const x of use) {
      let s = each(x);
      const k = x.kind;
      x.share = s;
      if (k === 'ok') {
        done.ok += s;
        continue;
      }
      if (k === 'slow') {
        done.slow += s;
        continue;
      }
      const counts = k !== 'fail' || D.on5xx;
      const silent = k === 'gone' || k === 'hang';
      const limit = wait(x);
      const helps = D.tries > 0 && nOk > 0;
      if (silent) {
        G.sus[x.id] ??= t;
        if (D.eject && t - G.sus[x.id] >= limit) {
          G.out[x.id] = t + D.eject;
          delete G.sus[x.id];
        }
      } else if (D.eject && counts && nOk) {
        const s1 = Math.min(s, 1 / Math.max(1, arr));
        back += s - s1;
        s = s1;
        G.out[x.id] = t + D.eject;
      }
      // Trying again after "refused" is always safe: nothing was sent. After that, the pod may already have done the work.
      const get =
        k === 'down'
          ? helps
          : silent
            ? helps && limit < PATIENCE
            : k === 'reset'
              ? helps && (D.engine === 'nginx' || D.on5xx)
              : helps && D.on5xx;
      const post = k === 'down' || k === 'gone' ? get : get && D.posts;
      const again = D.engine === 'nginx' ? 0 : (share.quick || 0) ** D.tries; // NGINX never tries the same pod twice for one request; others may
      const code = k === 'fail' ? '500' : silent ? (limit < PATIENCE ? '504' : 'none') : '502';
      const buy = w.users.checkoutShare;
      lose(code, s * main, get ? again : 1, post ? again : 1);
      const saved = s * ((get ? 1 - again : 0) * (1 - buy) + (post ? 1 - again : 0) * buy);
      back += saved;
      if (silent && saved) late.push([saved * main, limit * 1000]);
      x.share = s;
      x.code = code;
      x.saved = !!get;
    }
    done.ok += back;
    if (!nOk) {
      const x = back;
      done.ok -= x;
    }
    if (done.slow) late.push([done.slow * main, slowS * 1000]);
  }
  for (const id in G.sus)
    if (!list.some((x) => String(x.id) === id && (x.kind === 'gone' || x.kind === 'hang'))) delete G.sus[id];
  G.hit = list.map((x) => ({
    id: x.id,
    p: x.p,
    name: x.p?.name || x.ghost,
    kind: x.kind,
    rps: (x.share || 0) * arr,
    code: x.code || '200',
    saved: !!x.saved,
    out: !!G.out[x.id],
  }));
  // A few of the failures are kept, as an access log would keep them all.
  const worst = G.hit
    .filter((x) => x.kind !== 'ok' && x.kind !== 'slow' && x.rps > 0.5)
    .sort((a, b) => b.rps - a.rps)[0];
  if (worst && t >= 0 && (G.past.at(-1)?.t ?? -9) < t - 1) {
    G.past.push({ t, ...worst });
    if (G.past.length > 60) G.past.shift();
  }
  G.missed = missed;
  G.codes = codes;
  G.known = list.length;
  return {
    toWeb: arr * done.ok,
    lost,
    late,
    codes,
    quickLost,
    gaveUp,
    okPods: use.filter((x) => x.kind === 'ok' && x.p && !x.ghost).map((x) => x.p),
    worst: Math.max(0, ...G.hit.filter((x) => x.kind !== 'ok').map((x) => x.rps)) / Math.max(1, arr),
  };
}

// --- one long connection each ---------------------------------------------------

/**
 * A Service balances connections, not requests. When each web pod keeps one
 * connection open and sends everything down it, a catalog pod's load is the
 * number of web pods that happened to pick it.
 */
export function pinned(w, webs, cats) {
  const P = (w.pins ??= {});
  const live = new Set(webs.map((p) => String(p.id)));
  for (const id in P) if (!live.has(id)) delete P[id];
  for (const p of webs)
    if (!cats.some((c) => c.id === P[p.id]))
      P[p.id] = cats.length ? cats[Math.floor(noise(w.seed, `pin${P[p.id] || 0}`, p.id) * cats.length)].id : null;
  return cats.map((c) => webs.filter((p) => P[p.id] === c.id).length / Math.max(1, webs.length));
}
