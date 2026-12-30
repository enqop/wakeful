// The beginner's steps: every button in every order must leave a picture that makes sense.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STEPS } from '../src/content/start.js';
import { byId } from '../src/content/experiments.js';

for (const S of STEPS)
  test(`start: ${S.title}`, () => {
    assert.ok(byId(S.next) && S.quiz.of[S.quiz.a]);
    const seen = new Set();
    const walk = (s, deep) => {
      const k = JSON.stringify(s);
      if (seen.has(k) || deep > 8) return;
      seen.add(k);
      const v = S.show(s);
      assert.ok(v.say && v.boxes.length && !/undefined|NaN|-\d+ to add/.test(JSON.stringify(v)), k + JSON.stringify(v));
      for (const [label, now, later] of S.acts) {
        assert.ok(typeof label === 'string' || label(s));
        const t = { ...s, ...now(s) };
        walk(t, deep + 1);
        if (later) walk({ ...t, ...later(t) }, deep + 1);
      }
    };
    walk(S.state, 0);
    assert.ok(seen.size > 1);
  });
test('start: Kubernetes puts back what was lost, and nobody else does', () => {
  const K = STEPS.find((s) => s.id === 'kubernetes');
  const off = K.acts[2];
  const s = { ...K.state, ...off[1](K.state) };
  assert.equal(s.copies, 4);
  assert.equal(off[2](s), null);
  assert.equal(off[2]({ ...s, kube: true }).copies, 6);
});
