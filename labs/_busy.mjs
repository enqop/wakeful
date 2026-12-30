// Runs inside the container of labs/limits.mjs: small bursts of real work on
// four threads, and how long each piece took.

import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const WORK = 5; // milliseconds of CPU per request
const LOOPS = Number(process.env.LOOPS || 0);
if (!isMainThread) {
  parentPort.on('message', (id) => {
    // Count work, not time: a stopped process must not be able to say that it is done.
    let x = 0;
    for (let i = 0; i < LOOPS; i++) x += Math.sqrt(i);
    parentPort.postMessage([id, x]);
  });
} else {
  // How many loops are 5 ms on this machine? Found before the limit matters, by the fastest of many tries.
  if (!LOOPS) {
    let best = Infinity;
    for (let k = 0; k < 40; k++) {
      const t = performance.now();
      let x = 0;
      for (let i = 0; i < 1e6; i++) x += Math.sqrt(i);
      if (x) best = Math.min(best, performance.now() - t);
    }
    console.log(Math.round((1e6 * WORK) / best));
    process.exit(0);
  }
  const stat = () => {
    for (const f of ['/sys/fs/cgroup/cpu.stat', '/sys/fs/cgroup/cpu/cpu.stat'])
      try {
        return Object.fromEntries(
          readFileSync(f, 'utf8')
            .trim()
            .split('\n')
            .map((l) => l.split(' '))
            .map(([k, v]) => [k, Number(v)]),
        );
      } catch {
        /* the other version of cgroups */
      }
    return {};
  };
  const threads = Array.from({ length: 4 }, () => new Worker(fileURLToPath(import.meta.url), { env: process.env }));
  const idle = [...threads];
  const queue = [];
  const started = new Map();
  const took = [];
  const next = () => {
    while (idle.length && queue.length) idle.pop().postMessage(queue.shift());
  };
  for (const w of threads)
    w.on('message', ([id]) => {
      took.push(performance.now() - started.get(id));
      idle.push(w);
      next();
    });
  await new Promise((r) => setTimeout(r, 700));
  const before = stat();
  const cpu = process.cpuUsage();
  const from = performance.now();
  let id = 0;
  // Ten requests at once, five times a second on average, at random moments.
  for (let at = 0; at < 12000; at += -Math.log(1 - Math.random()) * 200) {
    await new Promise((r) => setTimeout(r, Math.max(0, from + at - performance.now())));
    for (let k = 0; k < 10; k++) {
      started.set(id, performance.now());
      queue.push(id++);
    }
    next();
  }
  while (took.length < id) await new Promise((r) => setTimeout(r, 10));
  const used = process.cpuUsage(cpu);
  const after = stat();
  took.sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      n: took.length,
      cores: (used.user + used.system) / 1000 / (performance.now() - from),
      p50: took[Math.floor(took.length * 0.5)],
      p99: took[Math.floor(took.length * 0.99)],
      slices: after.nr_periods - before.nr_periods,
      stopped: after.nr_throttled - before.nr_throttled,
    }),
  );
  process.exit(0);
}
