// The page shows one intention in four dialects. This feeds what it shows to
// the real NGINX, the real Traefik and a real Kubernetes API, and asks each
// whether it can read it.
//   (cd gateway && docker compose up -d)   then   node check-dialects.mjs

import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DIALECTS, text } from '../../src/content/dialects.js';
import { INTENTS, specFor } from '../../src/content/door.js';

const keys = Object.keys(INTENTS);
const sets = [[], ...keys.map((k) => [k]), ...keys.flatMap((a, i) => keys.slice(i + 1).map((b) => [a, b])), keys];
const dir = mkdtempSync(join(tmpdir(), 'outagemedic-'));
chmodSync(dir, 0o755);
const docker = (args, input) => spawnSync('docker', args, { input, encoding: 'utf8' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const say = (who, set, ok, why = '') => {
  if (!ok) {
    bad++;
    console.log(`  ${who} cannot read [${set}]: ${why.trim()}`);
  }
};

// NGINX reads a file and says whether it would start.
sets.forEach((s, i) =>
  writeFileSync(join(dir, `n${i}.conf`), `events {}\nhttp {\n${text(DIALECTS.nginx.render(specFor(s, 'nginx')))}\n}\n`),
);
const n = docker([
  'run',
  '--rm',
  '-v',
  `${dir}:/c:ro`,
  'nginx:1.30-alpine',
  'sh',
  '-c',
  sets.map((_, i) => `echo "== ${i}"; nginx -t -c /c/n${i}.conf 2>&1`).join('; '),
])
  .stdout.split('== ')
  .slice(1);
n.forEach((o, i) => say('NGINX', sets[i], /test is successful/.test(o), o));
console.log(`NGINX      read ${n.length} files`);

// Traefik follows a file while running, and lists what it made of it.
writeFileSync(join(dir, 'live.yml'), text(DIALECTS.traefik.render(specFor([], 'traefik'))));
const id = execFileSync(
  'docker',
  [
    'run',
    '-d',
    '--rm',
    '-p',
    '127.0.0.1:9480:8080',
    '-v',
    `${dir}:/c:ro`,
    'traefik:v3.8',
    '--api.insecure',
    '--providers.file.directory=/c',
    '--providers.file.watch',
    '--providers.providersthrottleduration=200ms',
    '--entrypoints.web.address=:80',
  ],
  { encoding: 'utf8' },
).trim();
try {
  await wait(2500);
  let k = 0;
  for (const s of sets) {
    const t = text(DIALECTS.traefik.render(specFor(s, 'traefik')));
    const mark = `m${k++}`; // one more router, so that we know which version it has read
    writeFileSync(
      join(dir, 'live.yml'),
      t.replace('  routers:\n', `  routers:\n    ${mark}: { rule: "Path(\`/${mark}\`)", service: web }\n`),
    );
    let raw = null;
    for (let i = 0; i < 40; i++) {
      await wait(250);
      raw = await fetch('http://127.0.0.1:9480/api/rawdata')
        .then((r) => r.json())
        .catch(() => null);
      if (raw?.routers?.[`${mark}@file`]) break;
    }
    const all = raw?.routers?.[`${mark}@file`] ? { ...raw.routers, ...raw.middlewares, ...raw.services } : null;
    const errs = all
      ? Object.entries(all)
          .filter(([, v]) => v.error || v.err || v.status === 'disabled')
          .map(([a, v]) => `${a}: ${v.error || v.err || v.status}`)
      : ['it did not load the file'];
    say('Traefik', s, !errs.length, errs.join('; ') + docker(['logs', '--tail', '3', id]).stderr);
  }
  console.log(`Traefik    read ${sets.length} files`);
} finally {
  docker(['stop', '-t', '1', id]);
}

// Kubernetes checks every field of an object before it stores it.
const kubectl = (input) =>
  new Promise((done) => {
    const c = spawn('docker', [
      'exec',
      '-i',
      'outagemedic-gateway-kube-1',
      'kubectl',
      'apply',
      '--dry-run=server',
      '--validate=strict',
      '-f',
      '-',
    ]);
    let err = '';
    c.stderr.on('data', (x) => {
      err += x;
    });
    c.on('close', (code) => done([code === 0, err]));
    c.stdin.end(input);
  });
await Promise.all(
  ['gateway', 'ingress'].map(async (d) => {
    for (let i = 0; i < sets.length; i += 6)
      await Promise.all(
        sets
          .slice(i, i + 6)
          .map(async (s) =>
            say(
              DIALECTS[d].name,
              s,
              ...(await kubectl(text(DIALECTS[d].render(specFor(s, d === 'gateway' ? 'traefik' : 'nginx'))))),
            ),
          ),
      );
    console.log(`Kubernetes read ${sets.length} × ${DIALECTS[d].name}`);
  }),
);
console.log(bad ? `${bad} problems` : 'Everything the page shows can be read by the real thing.');
process.exit(bad ? 1 : 0);
