// What the labs share: a question before the run, load that does not wait for
// answers, and percentiles.

import http from 'node:http';
import { createInterface } from 'node:readline/promises';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const pick = (xs, p) =>
  xs.length ? xs.toSorted((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))] : NaN;
export const exp = (mean) => -Math.log(1 - Math.random()) * mean;
export const ms = (x) => (x >= 1000 ? `${(x / 1000).toFixed(1)} s` : `${x.toFixed(x < 10 ? 1 : 0)} ms`);
export const has = (f) => process.argv.includes(f);

/** Ask first. Reading a result is easy; having expected it is the hard part. */
export async function predict(question, options) {
  console.log(`\n${question}`);
  options.forEach((o, i) => console.log(`  ${i + 1}  ${o}`));
  if (!process.stdin.isTTY || has('--yes')) return null;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  let a;
  do a = Number(await rl.question('\nYour prediction  ')) - 1;
  while (!options[a]);
  rl.close();
  return a;
}
export const verdict = (mine, right, options) =>
  mine === null
    ? ''
    : mine === right
      ? 'You called it.\n'
      : `You said "${options[mine]}". It was "${options[right]}".\n`;

export const serve = (handler) =>
  new Promise((r) => {
    const s = http.createServer(handler);
    s.keepAliveTimeout = 30000;
    s.listen(0, '127.0.0.1', () =>
      r({
        port: s.address().port,
        close: () => {
          s.close();
          s.closeAllConnections();
        },
      }),
    );
  });

const agent = new http.Agent({ keepAlive: true, maxSockets: 4000 });
/** One request. Resolves to a status, or to 'timeout' or an error code. Never throws. */
export function call(port, path = '/', timeout = 0) {
  return new Promise((done) => {
    const q = http.get({ port, host: '127.0.0.1', path, agent }, (res) => {
      res.resume();
      res.on('end', () => {
        clearTimeout(t);
        done(res.statusCode);
      });
      res.on('error', () => {
        clearTimeout(t);
        done('cut off');
      });
    });
    const t = timeout
      ? setTimeout(() => {
          done('timeout');
          q.destroy();
        }, timeout)
      : null;
    q.on('error', (e) => {
      clearTimeout(t);
      done(e.code || 'error');
    });
  });
}

/**
 * Visitors who come when they come: `rate` per second at random moments,
 * whether or not the earlier ones have been served. A tool that waits for an
 * answer before it sends the next request hides exactly what these labs show.
 */
export async function visitors(rate, secs, one) {
  const from = performance.now();
  const all = [];
  let next = 0;
  while (next < secs * 1000) {
    const now = performance.now() - from;
    while (next <= now && next < secs * 1000) {
      all.push(one(next / 1000));
      next += exp(1000 / rate);
    }
    await sleep(1);
  }
  return Promise.all(all);
}
