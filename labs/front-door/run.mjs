// Break the same thing behind NGINX and behind Traefik, and count what visitors
// get. Every number printed is measured, now, on your machine.
//   node run.mjs            all experiments      node run.mjs dead slow    some of them
import http from 'node:http';
import { execFileSync } from 'node:child_process';

const NGINX = 9180;
const TRAEFIK = 9280;
const PODS = [9101, 9102, 9103, 9104];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (...x) => console.log(...x);
const pct = (n, of) => `${((100 * n) / Math.max(1, of)).toFixed(1)}%`;

/** One request. Never throws: a refusal is a result too. */
const ask = (port, path, { method = 'GET', agent, wait = 8000 } = {}) =>
  new Promise((done) => {
    const t = performance.now();
    const end = (code, pod) => done({ code, pod, ms: performance.now() - t });
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        path,
        method,
        agent,
        timeout: wait,
        headers: method === 'POST' ? { 'content-type': 'text/plain', 'content-length': 2 } : {},
      },
      (res) => {
        res.resume();
        res.on('end', () => end(res.statusCode, res.headers['x-pod']));
      },
    );
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', () => end(0));
    req.end(method === 'POST' ? 'hi' : undefined);
  });

/** Visitors arrive at a steady rate and do not wait for each other. */
async function crowd(port, path, { rps = 200, secs = 5, method = 'GET', wait } = {}) {
  const agent = new http.Agent({ keepAlive: true, maxSockets: 2000 });
  const all = [];
  const t0 = performance.now();
  for (let i = 0; i < rps * secs; i++) {
    const due = t0 + (i * 1000) / rps;
    const now = performance.now();
    if (due > now) await sleep(due - now);
    all.push(ask(port, path, { method, agent, wait }));
  }
  const got = await Promise.all(all);
  agent.destroy();
  const ms = got.map((g) => g.ms).sort((a, b) => a - b);
  const codes = {};
  const pods = {};
  for (const g of got) {
    codes[g.code || 'no answer'] = (codes[g.code || 'no answer'] || 0) + 1;
    if (g.pod) pods[g.pod] = (pods[g.pod] || 0) + 1;
  }
  const n = got.length;
  return {
    n,
    bad: got.filter((g) => g.code !== 200).length / n,
    codes,
    pods,
    p50: ms[Math.floor(n * 0.5)],
    p99: ms[Math.floor(n * 0.99)],
    max: ms[n - 1],
  };
}
const show = (name, r) =>
  say(
    `  ${name.padEnd(34)} bad ${pct(r.bad * r.n, r.n).padStart(6)}   p50 ${String(Math.round(r.p50)).padStart(5)} ms   p99 ${String(Math.round(r.p99)).padStart(5)} ms   ${Object.entries(
      r.codes,
    )
      .map(([c, k]) => `${c}×${k}`)
      .join(' ')}${r.pods['pod-1'] !== undefined ? `   pod-1 got ${pct(r.pods['pod-1'], r.n)}` : ''}`,
  );
const ctl = (i, path) =>
  new Promise((ok, no) =>
    http
      .get({ host: '127.0.0.1', port: PODS[i], path }, (r) => {
        let t = '';
        r.on('data', (d) => {
          t += d;
        });
        r.on('end', () => ok(JSON.parse(t)));
      })
      .on('error', no),
  );
const be = (i, mode) => ctl(i, `/be?mode=${mode}`);
const seen = (i) => ctl(i, '/seen');
const docker = (...a) =>
  execFileSync('docker', ['compose', ...a], {
    stdio: ['ignore', 'pipe', 'pipe'],
    cwd: new URL('.', import.meta.url).pathname,
  }).toString();
/** Everyone behaves again, and NGINX forgets which pods it was avoiding. */
const calm = async () => {
  for (let i = 0; i < 4; i++) await be(i, 'ok');
  docker('exec', '-T', 'nginx', 'nginx', '-s', 'reload');
  await sleep(900);
};
const both = async (paths, o) => {
  const out = {};
  for (const [name, port, path] of paths) {
    out[name] = await crowd(port, path, o);
    show(name, out[name]);
  }
  return out;
};
/** NGINX and Traefik side by side, at the same moment, so that neither has a head start. */
const together = async (rows) => {
  const got = await Promise.all(rows.map(([, port, path, o]) => crowd(port, path, { rps: 100, ...o })));
  rows.forEach(([name], i) => show(name, got[i]));
  return Object.fromEntries(rows.map(([name], i) => [name, got[i]]));
};

const LAB = {
  async calm() {
    say('\nNothing is wrong. Four pods, 40 ms of work.');
    return together([
      ['NGINX', NGINX, '/'],
      ['Traefik', TRAEFIK, '/'],
    ]);
  },

  async down() {
    say('\nThe process in pod-1 has crashed. Its machine is fine and answers "connection refused".');
    await be(0, 'down');
    return together([
      ['NGINX, GET', NGINX, '/'],
      ['NGINX, POST', NGINX, '/', { method: 'POST' }],
      ['Traefik, GET', TRAEFIK, '/'],
      ['Traefik, POST', TRAEFIK, '/', { method: 'POST' }],
      ['Traefik with retry, GET', TRAEFIK, '/again/'],
      ['Traefik with retry, POST', TRAEFIK, '/again/', { method: 'POST' }],
      ['Traefik with health checks, GET', TRAEFIK, '/check/'],
    ]);
  },
  async reset() {
    say('\npod-1 takes the request, then dies without a word.');
    await be(0, 'reset');
    const a = await together([
      ['NGINX, GET', NGINX, '/', { secs: 4 }],
      ['Traefik, GET', TRAEFIK, '/', { secs: 4 }],
      ['Traefik with retry, GET', TRAEFIK, '/again/', { secs: 4 }],
    ]);
    await calm();
    await be(0, 'reset');
    return {
      ...a,
      ...(await together([
        ['NGINX, POST', NGINX, '/', { method: 'POST' }],
        ['Traefik, POST', TRAEFIK, '/', { method: 'POST' }],
        ['Traefik with retry, POST', TRAEFIK, '/again/', { method: 'POST' }],
      ])),
    };
  },
  async silent() {
    say('\nThe machine under pod-1 has lost power. Nobody says "refused". Nobody says anything.');
    docker('pause', 'pod-1');
    const r = await together([
      ['NGINX, GET', NGINX, '/', { secs: 8, wait: 10000 }],
      ['Traefik, GET', TRAEFIK, '/', { secs: 8, wait: 10000 }],
    ]);
    docker('unpause', 'pod-1');
    await sleep(1500);
    return r;
  },
  async slow() {
    say('\npod-1 takes 900 ms instead of 40.');
    await be(0, 'slow');
    const o = { rps: 300 };
    const a = await together([
      ['NGINX, in turn', NGINX, '/', o],
      ['Traefik, in turn', TRAEFIK, '/', o],
    ]);
    await calm();
    await be(0, 'slow');
    return {
      ...a,
      ...(await together([
        ['NGINX, least_conn', NGINX, '/least/', o],
        ['Traefik, p2c', TRAEFIK, '/least/', o],
      ])),
    };
  },
  async fast() {
    say('\npod-1 fails, and fails instantly: a 500 after 1 ms.');
    await be(0, 'fail');
    const o = { rps: 300 };
    const a = await together([
      ['NGINX, in turn', NGINX, '/', o],
      ['Traefik, in turn', TRAEFIK, '/', o],
    ]);
    const b = await together([
      ['NGINX, least_conn', NGINX, '/least/', o],
      ['Traefik, p2c', TRAEFIK, '/least/', o],
    ]);
    return { ...a, ...b, ...(await together([['NGINX, a 500 also means "try another"', NGINX, '/sales/', o]])) };
  },
  async codes() {
    say('\nWhich number do you get when…');
    const line = (t, r) =>
      say(
        `  ${t.padEnd(66)} ${r.code || 'nothing at all'} after ${r.ms < 1000 ? `${Math.round(r.ms)} ms` : `${(r.ms / 1000).toFixed(1)} s`}`,
      );
    for (let i = 0; i < 4; i++) await be(i, 'hang');
    const [h, t] = await Promise.all([ask(NGINX, '/quick/', { wait: 12000 }), ask(TRAEFIK, '/', { wait: 12000 })]);
    line('every pod hangs, NGINX with a 2 s read timeout, trying all four', h);
    line('every pod hangs, Traefik, which by default waits; we hung up', t);
    await calm();
    for (let i = 0; i < 4; i++) await be(i, 'down');
    const a = await ask(NGINX, '/');
    const b = await ask(TRAEFIK, '/');
    line('every pod is down, NGINX', a);
    line('every pod is down, Traefik', b);
    await sleep(3500);
    const d = await ask(TRAEFIK, '/check/');
    line('every pod is down and the health check has noticed, Traefik', d);
    return { hang: h, hangT: t, gone: a, goneT: b, unhealthy: d };
  },
  async reuse() {
    say('\nHow many connections do 1,000 requests need?');
    const out = {};
    for (const [name, port] of [
      ['NGINX', NGINX],
      ['Traefik', TRAEFIK],
    ]) {
      for (let i = 0; i < 4; i++) await be(i, 'down');
      await calm();
      await crowd(port, '/', { rps: 250, secs: 4 });
      const s = await Promise.all([0, 1, 2, 3].map(seen));
      out[name] = s.reduce((x, y) => x + y.connections, 0);
      say(
        `  ${name.padEnd(34)} ${out[name]} new connections to the pods for ${s.reduce((x, y) => x + y.requests, 0)} requests`,
      );
    }
    return out;
  },
};
const want = process.argv.slice(2).filter((x) => LAB[x]);
const results = {};
for (const k of want.length ? want : Object.keys(LAB)) {
  await calm();
  results[k] = await LAB[k]();
}
await calm();
if (process.env.JSON_OUT)
  (await import('node:fs')).writeFileSync(process.env.JSON_OUT, JSON.stringify(results, null, 1));
say('');
