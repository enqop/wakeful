// Every claim in the lessons, and every answer to an incident, is checked here
// against the simulator. If the engine changes, the words have to stay true.

import test from 'node:test';
import assert from 'node:assert/strict';
import { EXPERIMENTS, CHAPTERS, defaults } from '../src/content/experiments.js';
import { INCIDENTS, PLACES, CAUSES } from '../src/content/incidents.js';
import { perform, truthOf } from '../src/content/lab.js';
import { play, cost, LIMIT } from '../src/content/desk.js';
import { start, tick } from '../src/engine/index.js';
import { exec } from '../src/shell/index.js';

const ids = new Set(EXPERIMENTS.map((e) => e.id));

for (const e of EXPERIMENTS) {
  test(`experiment: ${e.title}`, () => {
    const r = perform(e);
    assert.ok(e.expect(r), `what the text says did not happen: ${e.tell(r)}`);
    const told = e.tell(r);
    assert.ok(!/NaN|undefined|Infinity|null/.test(told), told);
    const p = e.predict;
    if (p.type === 'choice') assert.ok(p.options[p.answer]);
    if (p.type === 'number') {
      const t = truthOf(e, r);
      assert.ok(t >= p.min && t <= p.max, `truth ${t} is off the slider`);
      assert.ok(Math.abs(Math.log(t / p.start)) > 0.15, 'the slider starts on the answer');
    }
    if (p.type === 'draw') {
      const s = r.span(p.key, 0, e.secs);
      assert.ok(p.known < e.secs / 2 && s.length === e.secs);
      assert.ok(Math.max(...s) <= p.max * 1.6, `${Math.max(...s)} does not fit on paper of ${p.max}`);
    }
    assert.ok(e.quiz.options[e.quiz.answer] && e.quiz.why);
    assert.ok(CHAPTERS.some((c) => c.n === e.ch));
  });

  test(`experiment knobs: ${e.title}`, () => {
    for (const [k, v] of Object.entries(e.knobs || {}))
      for (const val of v.of) {
        const r = perform(e, { ...defaults(e), [k]: val }, false);
        for (const [key] of e.chart.keys)
          assert.ok(r.span(key, 0, e.secs).every(Number.isFinite), `${k}=${val} ${key}`);
        assert.ok(String(v.say(val)).length);
      }
  });

  test(`experiment commands: ${e.title}`, () => {
    const w = start(e.scn(defaults(e)));
    while (w.t < Math.min(e.secs, 60)) tick(w, e.scn(defaults(e)));
    for (const [cmd] of e.real) {
      const line = cmd.replace('<node>', w.nodes[0].name).replace('<name>', w.pods[0].name);
      const r = exec(w, line, {});
      assert.ok(!/command not found|Usage|^Try|No key|Which/.test(r.out), `${line} -> ${r.out}`);
    }
  });
}

const bad = (p, from) => cost(p.w, from, 1500);
for (const i of INCIDENTS) {
  test(`incident: ${i.title}`, () => {
    const nothing = play(i, [], 1500);
    assert.ok(nothing.paged < (i.pageAt || 400) + 1);
    const left = nothing.healedAt === null ? 1500 : nothing.healedAt;
    assert.ok(nothing.healedAt === null || i.slowly, `heals by itself at ${nothing.healedAt}`);
    const paths = [['reference', i.fix], ...(i.also || []).map((a) => [a.say, a.cmds])];
    for (const [say, cmds] of paths) {
      const p = play(i, cmds, 1500);
      const failed = p.out.filter((o) => o.bad || /none/.test(o.line.replace('--sync-policy none', '')));
      assert.equal(failed.length, 0, `${say}: ${failed.map((o) => `${o.line} -> ${o.out}`)}`);
      assert.ok(p.healedAt !== null && p.healedAt < left - 200, `${say}: healed at ${p.healedAt}`);
      if (!i.calm)
        assert.ok(
          bad(p, 0) < 0.75 * bad(nothing, 0) || bad(nothing, 0) < 2,
          `${say}: cost ${bad(p, 0)} against ${bad(nothing, 0)}`,
        );
    }
    for (const m of i.wrong) {
      const p = play(i, m.cmds, 1500);
      assert.equal(p.out.filter((o) => o.bad).length, 0, `${m.say}: ${p.out.map((o) => o.out)}`);
      assert.ok(p.healedAt === null || p.healedAt > left - 30, `the wrong move works: ${m.say}, at ${p.healedAt}`);
    }
    assert.ok(LIMIT > 1500);
  });

  test(`incident text: ${i.title}`, () => {
    for (const x of i.where)
      assert.ok(
        PLACES.some(([k]) => k === x),
        x,
      );
    for (const x of i.cause)
      assert.ok(
        CAUSES.some(([k]) => k === x),
        x,
      );
    for (const n of i.next) assert.ok(ids.has(n), `next: ${n}`);
    assert.equal(i.hints.length, 3);
    assert.ok(i.prevent.length >= 3 && i.what && i.tell && i.lesson);
  });
}
