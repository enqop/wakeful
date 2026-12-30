// The knee, for real: one HTTP server with 8 workers, and more and more visitors.
//
//   node labs/knee.mjs          about 45 seconds, needs nothing but Node
//
// Each request occupies a worker for 10 ms on average, as a database call would.
// So the server can do 8 / 0.010 = 800 a second, and we know exactly how busy it is.

import { call, exp, has, ms, pick, predict, serve, sleep, verdict, visitors } from './_kit.mjs';
import { waitFor } from '../src/engine/math.js';

const WORKERS = 8;
const JOB = 10;
const LEVELS = [0.5, 0.7, 0.8, 0.9, 0.95];
const SECS = Number(process.env.SECS || 8);

let free = WORKERS;
const queue = [];
let worked = 0;
const s = await serve(async (_, res) => {
  if (free > 0) free--;
  else await new Promise((r) => queue.push(r));
  const t = performance.now();
  await sleep(exp(JOB));
  worked += performance.now() - t;
  if (queue.length) queue.shift()();
  else free++;
  res.end('ok');
});

// A timer is never early and often a little late, so measure what a job really takes here.
await visitors(200, 2, () => call(s.port));
worked = 0;
let n = 0;
await visitors(300, 2, () => (n++, call(s.port)));
const job = worked / n;
const can = (WORKERS * 1000) / job;

const options = ['About twice as long', 'About 5 times as long', 'More than 15 times as long'];
console.log(`This server can answer ${Math.round(can)} requests a second: ${WORKERS} workers, ${ms(job)} each.`);
const mine = await predict(
  'Visitors go from 50% to 95% of what it can do. How long do they now wait for a free worker, compared with before?',
  options,
);

console.log('\n busy     visitors/s   median   slowest 1%   waiting for a worker: here   on paper');
const waits = [];
const rows = [];
for (const rho of LEVELS) {
  const took = [];
  worked = 0;
  const from = performance.now();
  await visitors(rho * can, SECS, async () => {
    const t = performance.now();
    await call(s.port);
    took.push(performance.now() - t);
  });
  const real = worked / (WORKERS * (performance.now() - from));
  const wait = took.reduce((a, b) => a + b, 0) / took.length - worked / took.length;
  waits.push(Math.max(0.05, wait));
  rows.push({ busy: real, p50: pick(took, 0.5), p99: pick(took, 0.99), wait, paper: waitFor(job, real, WORKERS) });
  console.log(
    ` ${`${Math.round(real * 100)}%`.padEnd(8)} ${String(Math.round(took.length / SECS)).padStart(10)} ${ms(pick(took, 0.5)).padStart(8)} ${ms(pick(took, 0.99)).padStart(12)} ${ms(Math.max(0, wait)).padStart(27)} ${ms(waitFor(job, real, WORKERS)).padStart(10)}`,
  );
}
s.close();
const x = waits.at(-1) / waits[0];
console.log(`
${verdict(mine, x > 12 ? 2 : x > 3.3 ? 1 : 0, options)}Not quite twice the visitors, ${Math.round(x)} times the wait for a worker.
"On paper" is the one-line formula the simulator uses (waitFor in src/engine/math.js).
Run it again: near 95% the number jumps around from run to run. That is part of the lesson.`);
if (has('--json')) console.log(JSON.stringify({ workers: WORKERS, job, rows }));
process.exit(0);
