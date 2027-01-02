// What the site says about your answers: which of them count, and what they say about you.

import test from 'node:test';
import assert from 'node:assert/strict';
import { answered, fresh, trust } from '../src/content/book.js';
import { byId, EXPERIMENTS } from '../src/content/experiments.js';
import { accepted, close, judge, judged, perform, tidy, truthOf } from '../src/content/lab.js';

const flat = (v, n = 100) => Array(n).fill(v);
const ramp = (a, b, n = 100) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));

test('a curve is judged on the paper it was drawn on, whatever is shown next to it later', () => {
  const e = byId('median-asleep'); // the slowest 1% are drawn into the same chart, six times as high
  const r = perform(e);
  assert.ok(judged(e, r, flat(5.1, e.secs - e.predict.known)).right);
  const high = judged(e, r, flat(40, e.secs - e.predict.known));
  assert.ok(!high.right && !/close/i.test(high.word), high.word);
});

test('level and shape are two things, and what it says fits what it counts', () => {
  assert.doesNotMatch(judge(flat(1), flat(0), 1).word, /right shape/);
  assert.ok(!judge(flat(1), flat(0), 1).right);
  assert.match(judge(ramp(0, 1), ramp(0, 1), 1).word, /Very close/);
  assert.match(judge(ramp(0, 0.4), ramp(0, 1), 1).word, /right shape, the wrong size/);
  assert.doesNotMatch(judge(ramp(1, 0), ramp(0, 1), 1).word, /shape, the|lose/);
  assert.ok(judge(ramp(0, 0.7), ramp(0, 1), 1).right, 'nearly the right size');
  for (const [a, b] of [
    [flat(0.15), flat(0)],
    [flat(0.5), ramp(0, 1)],
    [ramp(0, 0.7), ramp(0, 1)],
    [ramp(0, 0.5), ramp(0, 1)],
    [flat(0.1), flat(0)],
  ]) {
    const j = judge(a, b, 1);
    assert.equal(j.right, /lose$|nearly/.test(j.word), j.word);
  }
});

test('the accepted range is what is accepted', () => {
  for (const e of EXPERIMENTS.filter((x) => x.predict.type === 'number')) {
    const truth = truthOf(e, perform(e));
    const [lo, hi] = accepted(e, truth);
    assert.ok(lo <= tidy(e, truth) && tidy(e, truth) <= hi, e.id);
    const step = e.predict.whole || lo >= 10 ? 1 : 0.1;
    for (const v of [lo, hi]) assert.ok(close(e, v, truth), `${e.id} ${v}`);
    if (lo > e.predict.min) assert.ok(!close(e, lo - step, truth), `${e.id} below ${lo}`);
    if (hi < e.predict.max) assert.ok(!close(e, hi + step, truth), `${e.id} above ${hi}`);
  }
});

test('wrong when sure and right when guessing do not cancel each other', () => {
  const cal = (...xs) => xs.map(([conf, n, right]) => ({ conf, n, right }));
  assert.equal(trust(cal([25, 3, 3], [95, 3, 0])), 'mixed');
  assert.equal(trust(cal([95, 3, 1])), 'early');
  assert.equal(trust(cal([95, 6, 3])), 'over');
  assert.equal(trust(cal([25, 4, 1], [95, 3, 0])), 'over');
  assert.equal(trust(cal([25, 4, 4], [95, 3, 3])), 'modest');
  assert.equal(trust(cal([50, 4, 2], [75, 4, 3], [95, 5, 5])), 'good');
  assert.equal(trust(cal([25, 4, 1], [50, 4, 2])), 'careful');
});

test('a check that was passed stays passed', () => {
  const b = fresh();
  answered(b, 'check-cloud', [true, true, true, true]);
  answered(b, 'check-cloud', [false, false, true, true], false);
  assert.equal(b.quiz['check-cloud'].right, true);
  assert.equal(b.quiz['check-cloud/0'].right, false, 'what was missed still comes back');
  answered(b, 'check-change', [false, true, true, true], false);
  assert.equal(b.quiz['check-change'].right, false);
});
