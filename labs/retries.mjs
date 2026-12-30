// The outage that outlives its cause, for real: a shop, a payment company that
// is slow for five seconds, and retries.
//
//   node labs/retries.mjs       about 40 seconds, needs nothing but Node
//
// The payment company allows 60 requests a second and counts the ones it refuses,
// as many real ones do. The shop sells 40 tickets a second. So there is room to spare.

import { call, predict, serve, sleep, verdict, visitors } from './_kit.mjs';
import { spark } from '../src/shell/board.js';

const SALES = 40;
const LIMIT = 60;
const TIMEOUT = 400;
const TRIES = 5;
const SLOW = [4, 9]; // seconds
const SECS = Number(process.env.SECS || 18);

const options = [
  'They work again within a second or two',
  'They stay broken until the end, long after the cause is gone',
];
const mine = await predict(
  `Payments get slow at ${SLOW[0]} s and are healthy again at ${SLOW[1]} s. The shop gives up after ${TIMEOUT} ms and tries up to ${TRIES} times. What do sales look like after ${SLOW[1]} s?`,
  options,
);

async function evening(budget) {
  const from = performance.now();
  const now = () => (performance.now() - from) / 1000;
  const seen = []; // when requests arrived, refused ones too
  const asked = new Array(SECS).fill(0);
  const pay = await serve(async (_, res) => {
    const t = now();
    if (t < SECS) asked[Math.floor(t)]++;
    seen.push(t);
    while (seen[0] < t - 1) seen.shift();
    if (seen.length > LIMIT) {
      res.statusCode = 429;
      return res.end();
    }
    await sleep(t > SLOW[0] && t < SLOW[1] ? 1500 : 30);
    res.end('paid');
  });
  const good = new Array(SECS).fill(0);
  const all = new Array(SECS).fill(0);
  let tokens = 0; // a retry budget: every sale adds a tenth of a retry
  await visitors(SALES, SECS, async (t) => {
    const at = Math.floor(t);
    all[at]++;
    tokens = Math.min(10, tokens + budget / 100);
    for (let i = 0; i < TRIES; i++) {
      if (i > 0 && budget) {
        if (tokens < 1) return;
        tokens--;
      }
      if ((await call(pay.port, '/charge', TIMEOUT)) === 200) {
        good[at]++;
        return;
      }
      await sleep(50 + Math.random() * 100);
    }
  });
  pay.close();
  return { good: good.map((g, i) => g / Math.max(1, all[i])), asked };
}

const [plain, capped] = await Promise.all([evening(0), evening(10)]);
const line = (xs, max) => xs.map((x) => spark([x], 0, max)).join('  ');
const late = (r) => r.good.slice(SLOW[1] + 2, SECS - 2).reduce((a, b) => a + b, 0) / (SECS - SLOW[1] - 4);
console.log(`
second            ${Array.from({ length: SECS }, (_, i) => String(i).padEnd(3)).join('')}
payments slow     ${Array.from({ length: SECS }, (_, i) => (i >= SLOW[0] && i < SLOW[1] ? '###' : '   ')).join('')}

No limit on retries
  sales that work ${line(plain.good, 1)}
  calls made      ${line(plain.asked, 250)}   up to ${Math.max(...plain.asked)}/s
Retries may add at most 10%
  sales that work ${line(capped.good, 1)}
  calls made      ${line(capped.asked, 250)}   up to ${Math.max(...capped.asked)}/s

${verdict(mine, late(plain) < 0.5 ? 1 : 0, options)}After the cause was gone, ${Math.round(late(plain) * 100)}% of sales worked without a limit on retries, and ${Math.round(late(capped) * 100)}% with one.
Nothing is broken in the first shop any more, except the loop: every refusal is retried, and every retry is refused.
In OutageMedic this is the incident "The provider says it is fixed".`);
if (process.argv.includes('--json')) console.log(JSON.stringify({ plain, capped }));
process.exit(0);
