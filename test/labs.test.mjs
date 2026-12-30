// The simulator against real processes. The measurements are in
// labs/measured.json; run the labs to make your own.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { run, slice } from '../src/engine/index.js';
import { waitFor } from '../src/engine/math.js';
import { byId } from '../src/content/experiments.js';
import { incident } from '../src/content/incidents.js';
import { perform } from '../src/content/lab.js';

const real = JSON.parse(readFileSync(new URL('../labs/measured.json', import.meta.url)));
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

test('waiting for a worker grows the way it does on a real server', () => {
  for (const r of real.knee.rows) {
    const paper = waitFor(real.knee.job, r.busy, real.knee.workers);
    // Below 60% both are under a millisecond, where a timer's own error is as large as the wait.
    if (r.busy > 0.6)
      assert.ok(paper / r.wait > 0.6 && paper / r.wait < 1.7, `${r.busy}: ${paper.toFixed(2)} ms, real ${r.wait} ms`);
    else assert.ok(paper < 1 && r.wait < 1);
  }
});

test('retries keep an outage going after its cause is gone, and a budget ends it', () => {
  const after = (r) => mean(r.good.slice(real.retries.slow[1] + 2, -2));
  assert.ok(after(real.retries.plain) < 0.05 && after(real.retries.budget) > 0.9);

  const { scn } = incident('provider-says-fixed');
  const buy = (checkout, web) => {
    const apps = { checkout: { retryBudget: checkout }, web: { retryBudget: web } };
    const setup = [...scn.setup, { do: 'config', apps }];
    return mean(slice(run({ ...scn, setup }, [], 600), 'buy', 400, 600));
  };
  assert.ok(buy(0, 0) < 0.05, 'without a budget it never ends');
  assert.ok(
    buy(10, 0) < 0.05,
    'nor with one in checkout only: web tries twice too, and 30 x 2 x 1.1 is over the limit',
  );
  assert.ok(buy(10, 10) > 0.9, 'with one in both layers it does');
});

test('a CPU limit hurts the slowest requests of a program that is half idle', () => {
  const { free, half } = real.limits;
  assert.ok(half.p99 > 2 * free.p99 && half.cores < 0.6 * 0.5 && half.stopped > 0);
  const r = perform(byId('half-busy'));
  assert.ok(r.at('catalog.p99', 50) > 2 * r.at('catalog.p99', 140));
  assert.ok(r.at('catalog.util', 50) < 0.6 && r.at('catalog.thr', 50) > 0.1);
});
