// What a container limit really does, for real: CPU first, then memory.
//
//   node labs/limits.mjs        about 25 seconds, needs Docker

import { execFile } from 'node:child_process';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ms, predict, verdict } from './_kit.mjs';

const dir = dirname(fileURLToPath(import.meta.url));
const IMAGE = process.env.IMAGE || 'node:22-alpine';
const docker = (...args) =>
  new Promise((done) =>
    execFile('docker', args, { maxBuffer: 1e7 }, (e, out, err) =>
      done({ code: e?.code ?? 0, out: out.trim(), err: err.trim() }),
    ),
  );

const ready = await docker('version', '--format', '{{.Server.Version}}');
if (ready.code) {
  console.error('This lab needs a running Docker (or Podman with a docker command). The others need only Node.');
  process.exit(1);
}

// --- CPU ---
const A = [
  'Nothing. Half of what it is allowed was free anyway',
  'They get a little slower, maybe 20%',
  'They get several times slower',
];
const mineA = await predict(
  'A program uses a quarter of a CPU core on average. You give its container a limit of half a core, twice what it uses. What happens to its slowest 1% of requests?',
  A,
);
const busy = (loops, ...limit) =>
  docker(
    'run',
    '--rm',
    ...limit,
    '-v',
    `${dir}:/labs:ro`,
    ...(loops ? ['-e', `LOOPS=${loops}`] : []),
    IMAGE,
    'node',
    '/labs/_busy.mjs',
  );
const loops = (await busy(null)).out;
const free = JSON.parse((await busy(loops)).out);
const held = JSON.parse((await busy(loops, '--cpus=0.5')).out);
const row = (n, r) =>
  ` ${n.padEnd(16)} ${`${r.cores.toFixed(2)} cores`.padStart(11)} ${ms(r.p50).padStart(9)} ${ms(r.p99).padStart(12)}   ${r.slices > 0 ? `${r.stopped} of ${r.slices} slices of 100 ms` : 'never'}`;
console.log(`\n${''.padEnd(17)} CPU it used    median   slowest 1%   stopped by the kernel`);
console.log(row('no limit', free));
console.log(row('limit 0.5 core', held));
const x = held.p99 / free.p99;
console.log(`\n${verdict(mineA, x > 2 ? 2 : x > 1.05 ? 1 : 0, A)}The slowest 1% took ${x.toFixed(1)} times as long, on a program that used ${Math.round(held.cores * 200)}% of what it was allowed.
A limit is not a speed. It is 50 ms of work in every 100 ms, for all threads together. Four threads spend that in 12 ms, and then all of them stand still.
The numbers come from cpu.stat, which every container can read: nr_periods and nr_throttled.`);

// --- memory ---
const B = [
  'An out-of-memory error with a stack trace',
  'A warning, and then slower and slower answers',
  'Nothing at all',
];
const mineB = await predict(
  'Another program slowly fills its memory. Its container may use 100 MB. What does its log say when that runs out?',
  B,
);
const name = `outagemedic-oom-${process.pid}`;
const eat = `const keep=[];process.on('exit',()=>console.log('bye'));process.on('SIGTERM',()=>{console.log('asked to stop');process.exit()});setInterval(()=>{keep.push(Buffer.alloc(8e6,1));console.log('holding '+keep.length*8+' MB')},120)`;
await docker('run', '--name', name, '--memory=100m', '--memory-swap=100m', IMAGE, 'node', '-e', eat);
const log = await docker('logs', name);
const end = await docker('inspect', '-f', '{{.State.ExitCode}} {{.State.OOMKilled}}', name);
await docker('rm', name);
console.log(`\n${log.out.split('\n').slice(-3).join('\n')}\n(end of log)\n\nExit code and OOMKilled: ${end.out}`);
console.log(`\n${verdict(mineB, 2, B)}The kernel does not ask. There is no error to catch, no goodbye, no last line. 137 is 128 + 9, and 9 is SIGKILL.
In Kubernetes the only trace is \`Last State: Terminated, Reason: OOMKilled\` in \`kubectl describe pod\`.`);
if (process.argv.includes('--json')) console.log(JSON.stringify({ free, held, end: end.out }));
