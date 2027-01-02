// The lessons: nothing in them may be broken, and what they claim has to be true.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STAGES, LESSONS, ROUTE, stageOf, needs, question, OLD, lesson } from '../src/content/path.js';
import { PARTS, LINKS, WIRES, JOURNEYS } from '../src/content/map.js';
import { EXPERIMENTS } from '../src/content/experiments.js';
import { INCIDENTS } from '../src/content/incidents.js';
import { WORDS, SPELLINGS } from '../src/content/words.js';
import { defaults, filled, lines, noteFor, added } from '../src/content/files.js';
import { TOGETHER } from '../src/content/path/8-on-call.js';
import { answered, clean, due, fresh, merge, review, isBook } from '../src/content/book.js';
import { fill, untilPaged } from '../src/content/desk.js';
import { start, tick, act, avg } from '../src/engine/index.js';
import { exec } from '../src/shell/index.js';

const root = new URL('../', import.meta.url);
const benches = LESSONS.flatMap((l) => [].concat(l.bench || []).map((b) => [l.id, b]));
const toys = LESSONS.flatMap((l) => [l.fig].filter(Boolean).map((f) => [l.id, f]));
const walks = LESSONS.flatMap((l) => [l.fig, l.inside].filter((f) => f?.steps).map((f) => [l.id, f]));

test('every experiment and every incident has one place on the path', () => {
  const tries = STAGES.flatMap((s) => Object.keys(s.tries));
  const calls = STAGES.flatMap((s) => s.calls);
  assert.deepEqual([...tries].sort(), EXPERIMENTS.map((e) => e.id).sort());
  assert.deepEqual([...calls].sort(), INCIDENTS.map((i) => i.id).sort());
  assert.equal(new Set(ROUTE.map((x) => x.hash)).size, ROUTE.length);
  for (const e of EXPERIMENTS) for (const l of needs(e.id)) assert.ok(l, `${e.id} builds on an unknown lesson`);
  for (const [, to] of Object.entries(OLD)) assert.ok(lesson(to));
});

test('an experiment comes after the lessons it builds on, or says so', () => {
  const later = [];
  for (const s of STAGES)
    for (const [id, on] of Object.entries(s.tries))
      for (const l of on) if (stageOf(l).n > s.n) later.push(`${id}: ${l}`);
  assert.deepEqual(later, ['two-owners: capacity', 'quiet-rescue: timeouts', 'sixty-seconds: timeouts']);
});

test('each lesson is complete', () => {
  assert.equal(new Set(LESSONS.map((l) => l.id)).size, LESSONS.length);
  for (const l of LESSONS) {
    for (const k of ['name', 'title', 'problem', 'short', 'explain']) assert.ok(l[k], `${l.id}: ${k}`);
    assert.ok(l.is.length && l.check.length >= 2 && l.words.length, l.id);
    assert.ok(l.fig || l.inside || l.bench || l.hands, `${l.id} has nothing to touch`);
    for (const w of l.words) assert.ok(WORDS[w], `${l.id}: the word ${w}`);
    for (const c of l.check) {
      assert.ok(c.of[c.a], l.id);
      assert.ok(
        c.of.every((x) => x.length === 2 && x[0] && x[1]),
        `${l.id}: each answer has a reason`,
      );
    }
    assert.ok(l.explain.points.length >= 2 && l.explain.model, l.id);
  }
  for (const s of STAGES) for (const c of s.check) assert.ok(c.of[c.a] && c.of.every((x) => x.length === 2), s.id);
});

test('the right answer is not always in the same place', () => {
  const at = LESSONS.flatMap((l) => l.check.map((c) => c.a));
  for (const i of [0, 1, 2])
    assert.ok(at.filter((a) => a === i).length >= 5, `answer ${i + 1}: ${at.filter((a) => a === i).length}`);
});

const sane = (v, where) => {
  const text = JSON.stringify(v, (k, x) => (typeof x === 'number' && !Number.isFinite(x) ? 'NaN' : x));
  assert.doesNotMatch(text, /undefined|NaN|\[object/, `${where}: ${text.slice(0, 200)}`);
  assert.ok(v.say, `${where} says nothing`);
  assert.ok(
    v.boxes.every((b) => b.name),
    where,
  );
};
/** Press everything, in every order, up to `deep` presses. */
function press(F, s0, where, seen = new Set(), deep = 5) {
  let edge = [s0];
  for (let d = 0; d <= deep && edge.length; d++) {
    const next = [];
    for (const s of edge) {
      const key = JSON.stringify(s);
      if (seen.has(key) || seen.size > 6000) continue;
      seen.add(key);
      const v = F.show(s);
      sane(v, `${where} ${key}`);
      const ids = new Set(v.boxes.map((b) => b.id));
      for (const g of v.go || [])
        for (const id of (Array.isArray(g) ? g[0] : g).split('>'))
          assert.ok(ids.has(id), `${where} ${key}: line to ${id}`);
      if (F.at) for (const id of ids) assert.ok(F.at[id], `${where}: where is ${id}?`);
      for (const a of F.acts || []) {
        if (a.slide)
          for (const x of [a.min, (a.min + a.max) >> 1, Math.round(a.min + (a.max - a.min) * 0.75), a.max])
            next.push({ ...s, [a.slide]: x });
        else {
          const t = { ...s, ...a[1](s) };
          next.push(t);
          if (a[2]) next.push({ ...t, ...a[2](t) });
          if (typeof a[0] === 'function') assert.ok(a[0](s));
        }
      }
      for (const [k, K] of Object.entries(F.knobs || {}))
        for (const x of K.of) {
          const t = { ...s, [k]: x };
          next.push({ ...t, ...(F.touched?.(t) || {}) });
        }
    }
    edge = next;
  }
  return [...seen].map((x) => JSON.parse(x));
}

test('every toy makes sense in every state', () => {
  for (const [id, F] of toys) if (F.show) press(F, F.state, id);
});

test('every file works in every version, and every goal can be reached', () => {
  for (const [id, B] of benches) {
    const seen = new Set();
    B.rungs.forEach((r, i) => {
      if (B.show) press(B, { ...defaults(B, 0), ...B.state, ...r.with, rung: i }, `${id}/${i}`, seen, 4);
      for (const [k] of r.text.matchAll(/(?<=⟦)\w+(?=⟧)/g)) assert.ok(B.knobs[k], `${id}: ${k}`);
    });
    const last = lines(B.rungs.at(-1).text);
    const told = last.filter((_, i) => noteFor(B.notes, last, i)).length;
    assert.ok(told >= last.length * 0.8, `${id} explains only ${told} of ${last.length} lines`);
    const states = [...seen].map((x) => JSON.parse(x));
    for (const [text, ok] of B.goals || []) {
      assert.ok(states.some(ok), `${id}: "${text}" cannot be reached`);
      assert.ok(
        !ok({ ...defaults(B, 0), ...B.state, ...B.rungs[0].with, rung: 0 }),
        `${id}: "${text}" is done before it begins`,
      );
    }
    for (const [m] of B.notes)
      assert.ok(
        B.rungs.some((r) => r.text.includes(m)),
        `${id}: no line contains ${m}`,
      );
  }
});

test('the last version of a file is the one in shop/', () => {
  let n = 0;
  for (const [id, B] of benches) {
    if (!B.file.startsWith('shop/')) continue;
    n++;
    assert.equal(
      filled(B.rungs.at(-1).text, defaults(B)),
      readFileSync(new URL(B.file, root), 'utf8'),
      `${id}: ${B.file}`,
    );
  }
  assert.ok(n >= 12);
});

test('every walk can be walked', () => {
  for (const [id, F] of walks) {
    const have = new Set(Object.keys(F.nodes));
    for (const st of F.steps) {
      assert.ok(st.say, id);
      for (const k of Object.keys(st.set || {})) have.add(k);
      for (const g of st.go || [])
        for (const x of (Array.isArray(g) ? g[0] : g).split('>')) assert.ok(have.has(x), `${id}: ${x}`);
      for (const x of st.hot || []) assert.ok(have.has(x), `${id}: ${x}`);
      if (st.ask) assert.ok(st.ask.of[st.ask.a] && st.ask.why, id);
    }
    if (F.at) for (const x of have) assert.ok(F.at[x], `${id}: where is ${x}?`);
  }
});

test('the mistake to find is on the line that is named', () => {
  for (const l of LESSONS) if (l.spot) assert.ok(lines(l.spot.text)[l.spot.line - 1]?.trim(), l.id);
});

/** Type the tasks of a lesson into the simulated terminal, a few seconds apart. */
function type(H, w, scn = {}) {
  const sh = {};
  for (const t of H.tasks) {
    const cmd = fill(w, t.cmd).replace('<name>', w.pods.filter((p) => p.app === 'web').at(-1)?.name);
    assert.match(cmd, t.ok, `"${cmd}" does not tick its own task`);
    const r = exec(w, cmd, sh);
    assert.doesNotMatch(r.out, /not found|unknown|usage:|no such/i, cmd);
    for (const a of r.acts) act(w, a);
    for (let i = 0; i < 12; i++) tick(w, scn);
  }
  return w;
}

test('the commands in the lessons work', () => {
  for (const l of LESSONS) {
    if (!l.hands || l.hands.together) continue;
    const scn = l.hands.scn || {};
    const w = start(scn);
    for (let i = 0; i < (l.hands.warm || 0); i++) tick(w, scn);
    type(l.hands, w, scn);
  }
});

test('the first incident, done together, really ends', () => {
  const w = start(TOGETHER);
  const paged = untilPaged(w, { scn: TOGETHER });
  assert.ok(paged > 100 && paged < 200);
  type(lesson('incident').hands, w, TOGETHER);
  for (let i = 0; i < 120; i++) tick(w, TOGETHER);
  assert.ok(avg(w, 'good', 45) > 0.995);
});

test('the map: every part has a lesson, and every line two ends', () => {
  const at = new Set();
  for (const [id, p] of Object.entries(PARTS)) {
    assert.ok(p.lessons.length && p.lessons.every(lesson), id);
    for (const k of ['at', 'tall']) {
      assert.ok(!at.has(k + p[k]), `${id} sits on another part`);
      at.add(k + p[k]);
    }
    assert.ok(
      LINKS.some(([a, b]) => a === id || b === id),
      `${id} is alone`,
    );
  }
  for (const [a, b, verb, why] of LINKS) assert.ok(PARTS[a] && PARTS[b] && verb && why, `${a} ${b}`);
  for (const j of JOURNEYS) for (const [w, say] of j.steps) assert.ok(WIRES.includes(w) && say, `${j.id}: ${w}`);
  for (const s of STAGES) for (const p of s.parts) assert.ok(PARTS[p], `${s.id}: ${p}`);
  const shown = new Set(Object.values(PARTS).flatMap((p) => p.lessons));
  assert.deepEqual(
    LESSONS.filter((l) => !shown.has(l.id)).map((l) => l.id),
    [],
    'a lesson is not on the map',
  );
});

test('words: each has a meaning and a lesson, and no spelling is used twice', () => {
  for (const [k, [name, what, id]] of Object.entries(WORDS)) assert.ok(name && what && lesson(id), k);
  const all = SPELLINGS.map(([s]) => s.toLowerCase());
  assert.deepEqual(
    all.filter((s, i) => all.indexOf(s) !== i),
    [],
  );
});

test('a lesson’s question comes back, and it is a different one', () => {
  const a = question('learn-docker', 0);
  const b = question('learn-docker', 1);
  assert.notEqual(a.q, b.q);
  assert.equal(question('check-cloud', 1).options.length > 1, true);
  assert.equal(question('one-in-ten').hash, 'one-in-ten');
  assert.equal(question('learn-docker/1', 0).q, b.q);
  assert.equal(question('learn-nothing'), null);
  for (const [i] of a.options.entries()) assert.ok(a.why(i));
});

test('every answer to a question says why, and the right one does not stand out', () => {
  const sets = {
    lessons: LESSONS.flatMap((l) => l.check),
    checks: STAGES.flatMap((s) => s.check),
    experiments: EXPERIMENTS.map((e) => e.quiz),
  };
  for (const [name, list] of Object.entries(sets)) {
    for (const c of list) {
      assert.ok(c.of.length > 1 && c.of[c.a], c.q);
      for (const [option, why] of c.of) assert.ok(option && why.length > 3, `${c.q} ${option}`);
      assert.ok(
        c.of.every(([, why], i) => i === c.a || why.length > 12),
        `${c.q}: a wrong answer without a reason`,
      );
    }
    // Whoever knows nothing picks the longest one. That must not work.
    const longest = list.filter((c) => c.of.every(([x], i) => i === c.a || x.length < c.of[c.a][0].length));
    assert.ok(longest.length <= list.length / 3, `${name}: the right answer is the longest ${longest.length} times`);
    for (let at = 0; at < 3; at++)
      assert.ok(list.filter((c) => c.a === at).length < list.length / 2, `${name}: too often in place ${at}`);
  }
});

test('missed questions come back tomorrow, and practice before that does not count as remembering', () => {
  const day = 86400e3;
  const b = fresh();
  answered(b, 'learn-copies', [true, false], false, 0);
  assert.deepEqual(due(b, 0), []);
  assert.deepEqual(due(b, day), ['learn-copies/1']);
  review(b, 'learn-copies/1', true, { now: day, conf: 75 });
  assert.equal(b.quiz['learn-copies/1'].due, 4 * day);
  review(b, 'learn-copies/1', true, { now: 2 * day });
  assert.deepEqual([b.quiz['learn-copies/1'].step, b.quiz['learn-copies/1'].due], [1, 4 * day]);
  // All right: one of them comes back anyway. And two from one place do not follow each other.
  answered(b, 'learn-docker', [true, true], true, 0);
  assert.equal(due(b, 3 * day).length, 1);
  answered(b, 'check-cloud', [false, false, true, true], false, 0);
  assert.notEqual(due(b, 9 * day)[0].split('/')[0], due(b, 9 * day)[1].split('/')[0]);
});

test('a damaged logbook loses its damaged entries and nothing else', () => {
  const good = { id: 'knee', at: 1, conf: 50, right: true };
  const b = clean({
    v: 1,
    preds: [null, {}, { id: 'x' }, good],
    quiz: { 'learn-git': null, 'learn-dns': 7, leak: { at: 1, right: true, due: 2, step: 1 } },
    incidents: [null, { id: 'x', at: 2, healed: true }, { id: 'y', at: 3, healed: false, secs: null }],
    said: { git: { text: {}, at: 1 }, dns: { text: 'x', at: 1 } },
    here: 'learn-git',
  });
  assert.deepEqual(b.preds, [good]);
  assert.deepEqual(
    [Object.keys(b.quiz), b.incidents.length, Object.keys(b.said), b.here],
    [['leak'], 1, ['dns'], undefined],
  );
  for (const x of [null, 3, [], {}, { v: 2 }, { v: 1, preds: {} }]) assert.equal(clean(x), null);
});

test('two logbooks merge, with what you wrote and where you were', () => {
  const a = { ...fresh(), said: { docker: { text: 'old', at: 1 } }, here: { hash: 'learn-git', at: 5 } };
  const b = { ...fresh(), said: { docker: { text: 'new', at: 2 }, git: { text: 'x', at: 1 } } };
  review(b, 'learn-docker', true, { now: 0 });
  const m = merge(a, b);
  assert.equal(m.said.docker.text, 'new');
  assert.equal(m.said.git.text, 'x');
  assert.equal(m.here.hash, 'learn-git');
  assert.equal(m.quiz['learn-docker'].step, 1);
  const before = { v: 1, preds: [], quiz: {}, incidents: [] };
  assert.ok(isBook(before));
  assert.equal(merge(before, before).here, undefined);
});

test('new lines are recognised', () => {
  assert.deepEqual([...added(['a', 'c'], ['a', 'b', 'c'])], [1]);
});
