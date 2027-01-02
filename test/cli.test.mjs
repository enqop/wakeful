// The command line, and the seal on running incidents.

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INCIDENTS, incident } from '../src/content/incidents.js';
import { Session } from '../src/content/session.js';
import { fill, play } from '../src/content/desk.js';
import { fresh, merge, calibration, overconfidence } from '../src/content/book.js';
import { EXPERIMENTS, defaults } from '../src/content/experiments.js';
import { lesson } from '../src/content/path.js';
import { mistakes } from '../src/cli/scenario.js';
import { ACTIONS, defaultInfra, defaultValues, slice } from '../src/engine/index.js';

const bin = new URL('../bin/wakeful.mjs', import.meta.url).pathname;
const hook = new URL('../.claude/hooks/sealed.mjs', import.meta.url).pathname;
const desk = () => {
  const WAKEFUL_HOME = mkdtempSync(join(tmpdir(), 'wakeful-'));
  const env = { ...process.env, WAKEFUL_HOME };
  const wakeful = (...args) => {
    try {
      return execFileSync(process.execPath, [bin, ...args], {
        env,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (e) {
      return `FAILED ${e.stdout}${e.stderr}`;
    }
  };
  const seal = (tool_name, tool_input) =>
    execFileSync(process.execPath, [hook], { env, encoding: 'utf8', input: JSON.stringify({ tool_name, tool_input }) });
  return { home: WAKEFUL_HOME, wakeful, seal };
};

test('an incident, one command at a time, from the page to the look back', () => {
  const { wakeful, home } = desk();
  assert.match(wakeful('look'), /FAILED[\s\S]*No incident is running/);
  assert.match(wakeful('page', 'nobody-can-buy'), /PAGE .*Checkout is failing/);
  assert.match(wakeful('ask', 'kubectl rollout undo deploy/catalog'), /would change the system/);
  assert.match(wakeful('over'), /It is not over/);
  assert.match(wakeful('call', 'catalog', 'release', '75'), /catalog, a new release, 75% sure/);
  assert.match(wakeful('do', 'git revert HEAD~1'), /Revert "catalog 4.3.0/);
  assert.match(wakeful('do', 'git push'), /main -> main/);
  assert.match(wakeful('wait', '150'), /good requests 100%/);
  const end = JSON.parse(wakeful('over', '--json'));
  assert.equal(end.recovered, true);
  assert.equal(end.hypothesisWas, 'yes');
  assert.match(end.moves[0].effect, /^saved/);
  assert.match(readFileSync(end.postmortem, 'utf8'), /## Timeline[\s\S]*`git push`[\s\S]*Recovered/);
  assert.ok(end.postmortem.startsWith(home));
  assert.equal(JSON.parse(wakeful('log', '--json')).incidents.length, 1);
  // Looking back twice does not count twice.
  wakeful('over');
  assert.equal(JSON.parse(wakeful('log', '--json')).incidents.length, 1);
});

test('a running incident is not thrown away, and each write-up is kept', () => {
  const { wakeful } = desk();
  wakeful('page', 'very-quiet');
  assert.match(wakeful('page', 'nobody-can-buy'), /^FAILED[\s\S]*still in[\s\S]*resume/);
  assert.match(wakeful('page', 'nobody-can-buy', '--new'), /PAGE/);
  wakeful('over', '--give-up');
  wakeful('page', 'nobody-can-buy');
  wakeful('over', '--give-up');
  assert.match(wakeful('drafts'), /nobody-can-buy-2\.md[\s\S]*nobody-can-buy\.md/);
  assert.match(wakeful('look', '--colour', 'red'), /^FAILED[\s\S]*no option --colour/);
  assert.match(wakeful('sim', 'knee', '--set', 'x=1'), /^FAILED[\s\S]*pods \(6, 8, 10\)/);
});

test('the path can be read in the terminal, and it knows where you are', () => {
  const { wakeful } = desk();
  assert.match(wakeful('list'), /1\. One computer[\s\S]*learn server[\s\S]*11\. On your own/);
  assert.match(wakeful('learn', 'docker'), /What is Docker\?[\s\S]*container/);
  assert.match(wakeful('learn', 'nonsense'), /^FAILED[\s\S]*No lesson/);
  const l = JSON.parse(wakeful('learn', 'docker', '--json'));
  assert.equal(l.id, 'docker');
  const all = JSON.parse(wakeful('list', '--json'));
  assert.equal(all.path.length, 11);
});

test('a lesson that was read and answered in the terminal counts', () => {
  const { wakeful } = desk();
  const { questions } = JSON.parse(wakeful('learn', 'server', '--json'));
  const right = questions.map((q) => {
    const c = lesson('server').check.find((x) => x.q === q.q);
    return c.a + 1;
  });
  assert.match(wakeful('learn', 'server', '--answer', '7'), /^FAILED[\s\S]*has 2 questions/);
  assert.match(wakeful('learn', 'server', '--answer', right.join()), /All right[\s\S]*Next: [\s\S]*learn network/);
  const path = JSON.parse(wakeful('list', '--json')).path;
  assert.deepEqual([path[0].items[0].done, path[0].items[0].right], [true, true]);
  // Without a name it goes on with the next one.
  assert.match(wakeful('learn'), /How does a request find your computer/);
});

test('a scenario with a mistake in it says which, and always ends', () => {
  const { wakeful, home } = desk();
  const f = join(home, 'wrong.json');
  const says = (scn, what) => {
    writeFileSync(f, JSON.stringify(scn));
    const out = wakeful('sim', f);
    assert.match(out, what);
    assert.doesNotMatch(out, /\n\s+at |NaN|undefined/, out);
  };
  says([], /A scenario is an object/);
  says({ events: [{ at: 1, do: 'surge' }] }, /"surge": "x" has to be a number/);
  says({ events: [{ do: 'flush' }] }, /"at" has to be a whole number/);
  says({ events: [{ at: 1, do: 'set', app: 'web', patch: { replicas: 'six' } }] }, /web\.replicas has to be a number/);
  says({ setup: [{ do: 'config', apps: { web: { colour: 1 } } }] }, /web has no setting "colour"/);
  says({ events: [{ at: 1, do: 'patch', path: 'a.b.c', val: 1 }] }, /a part that does not exist/);
  says({ events: [{ at: 1, do: 'patch', path: 'db.slow', val: 'x' }] }, /is not a number in this run/);
  for (const every of ['0', '-1', 'x'])
    assert.match(wakeful('sim', 'knee', '--every', every), /--every is a whole number/);
  assert.match(wakeful('sim', 'knee', '--set', 'pods=many'), /does not fit the knob pods/);
  assert.match(wakeful('sim', 'knee', '--set', 'pods=8', '--set', 'colour=1'), /"colour" is not a knob/);
  for (const i of INCIDENTS) assert.deepEqual(mistakes(i.scn), [], i.id);
  for (const e of EXPERIMENTS) assert.deepEqual(mistakes(e.scn(defaults(e))), [], e.id);
});

test('quotes survive the way through the shell, and an old incident waits', () => {
  const { wakeful, home } = desk();
  wakeful('page', 'nobody-can-buy');
  wakeful('do', 'git', 'revert', 'HEAD~1');
  const f = join(home, 'incident.json');
  wakeful('do', 'git', 'commit', '-m', 'two words');
  const s = JSON.parse(readFileSync(f, 'utf8'));
  assert.equal(s.typed.at(-1)[1], 'git commit -m "two words"');
  writeFileSync(f, JSON.stringify({ ...s, at: s.at - 5 * 3600e3 }));
  assert.match(wakeful('look'), /^FAILED[\s\S]*resume/);
  assert.match(wakeful('page', 'very-quiet'), /^FAILED[\s\S]*still in/);
  assert.match(wakeful('resume'), /since the page/);
  assert.match(wakeful('look'), /^14:/);
  writeFileSync(f, JSON.stringify({ ...s, acts: [{ at: 1, do: 'magic' }] }));
  assert.match(wakeful('look'), /^FAILED[\s\S]*damaged/);
});

test('a damaged logbook is put aside, not written over', () => {
  const { wakeful, home } = desk();
  writeFileSync(join(home, 'logbook.json'), '{"v":1,"preds":[');
  assert.match(wakeful('try', 'three-tries', '--answer', '9', '--sure', '95'), /surprised you/);
  assert.equal(readFileSync(join(home, 'logbook.json.broken'), 'utf8'), '{"v":1,"preds":[');
  assert.equal(JSON.parse(wakeful('log', '--json')).predictions.length, 1);
});

test('the outcome of an experiment is withheld until there is a prediction', () => {
  const { wakeful } = desk();
  const before = wakeful('show', 'three-tries', '--json');
  assert.equal(JSON.parse(before).predicted, false);
  assert.ok(!/whatHappened|"why"/.test(before));
  assert.match(
    wakeful('try', 'three-tries', '--answer', '9', '--sure', '95'),
    /surprised you[\s\S]*The answer: 27 queries/,
  );
  assert.match(JSON.parse(wakeful('show', 'three-tries', '--json')).whatHappened, /27/);
  const log = JSON.parse(wakeful('log', '--json'));
  assert.deepEqual([log.predictions[0].right, log.predictions[0].sure], [false, 95]);
});

for (const id of ['nobody-can-buy', 'five-are-fine', 'where-is-my-ticket'])
  test(`${id}: saved, loaded and played on is the same incident`, () => {
    const inc = incident(id);
    const s = new Session(inc);
    for (const [d, c] of inc.fix) {
      s.wait(s.paged + d - s.w.t);
      s.run(fill(s.w, c));
    }
    s.wait(60);
    const again = new Session(inc, JSON.parse(JSON.stringify(s.save())));
    s.wait(200);
    again.wait(200);
    for (const k of ['good', 'user.p99', 'db.util', 'queue.age']) assert.deepEqual(slice(again.w, k), slice(s.w, k), k);
    const whole = play(inc, inc.fix, s.w.t);
    assert.deepEqual(slice(whole.w, 'good'), slice(s.w, 'good'));
  });

test('an incident of your own is played to the end before it is called fair', () => {
  const { wakeful, home } = desk();
  const f = join(home, 'mine.json');
  const mine = { ...INCIDENTS[0], id: 'mine' };
  writeFileSync(f, JSON.stringify(mine));
  assert.match(wakeful('check', f), /^Fair/);
  writeFileSync(f, JSON.stringify({ ...mine, fix: mine.wrong[0].cmds }));
  assert.match(wakeful('check', f), /does not end it/);
  writeFileSync(f, JSON.stringify({ ...mine, wrong: [{ say: 'Roll back', cmds: mine.fix }] }));
  assert.match(wakeful('check', f), /listed as a wrong move, but it ends the incident/);
  writeFileSync(f, JSON.stringify({ ...mine, hints: [], scn: { events: [{ at: 1, do: 'magic' }] } }));
  assert.match(wakeful('check', f), /"hints" needs at least 3[\s\S]*"magic" is not something/);
});

test('any scenario can be run and read', () => {
  const { wakeful, home } = desk();
  const f = join(home, 's.json');
  writeFileSync(
    f,
    JSON.stringify({
      scn: { events: [{ at: 20, do: 'surge', x: 2, ramp: 5 }] },
      secs: 60,
      commands: [[30, 'kubectl scale deploy/web --replicas=9']],
    }),
  );
  const r = JSON.parse(wakeful('sim', f, '--keys', 'rps,web.replicas', '--every', '20', '--json'));
  assert.deepEqual(r.keys, ['t', 'rps', 'web.replicas']);
  assert.ok(r.rows[2][1] > 1.8 * r.rows[0][1] && r.rows[1][2] > 6, JSON.stringify(r.rows));
  assert.match(wakeful('sim', 'knee', '--set', 'pods=10'), /user\.p99/);
});

test('while an incident is running, its answer is sealed', () => {
  const { wakeful, seal } = desk();
  const read = ['Read', { file_path: new URL('../src/content/incidents.js', import.meta.url).pathname }];
  assert.equal(seal(...read), '');
  wakeful('page', 'very-quiet');
  for (const [tool, input] of [
    read,
    ['Grep', { pattern: 'expired' }],
    ['Grep', { pattern: 'expired', path: 'src' }],
    ['Bash', { command: 'cat src/content/incidents.js' }],
    ['Bash', { command: 'grep -rn certificate .' }],
    ['Bash', { command: 'cat src/content/*' }],
  ])
    assert.match(seal(tool, input), /"deny"/, JSON.stringify(input));
  for (const [tool, input] of [
    ['Read', { file_path: 'docs/scenarios.md' }],
    ['Grep', { pattern: 'x', path: 'src/engine' }],
    ['Bash', { command: 'node bin/wakeful.mjs ask "git show HEAD~1"' }],
    ['Bash', { command: 'cat src/content/experiments.js' }],
  ])
    assert.equal(seal(tool, input), '', JSON.stringify(input));
  wakeful('over', '--give-up');
  assert.equal(seal(...read), '');
});

test('two logbooks become one, and nothing counts twice', () => {
  const p = (id, at, conf, right) => ({ id, at, conf, right });
  const a = { ...fresh(), preds: [p('x', 1, 95, false), p('y', 3, 75, true)] };
  const b = { ...fresh(), preds: [p('x', 1, 95, false), p('x', 9, 95, true)], quiz: { x: { at: 5, right: true } } };
  const m = merge(a, b);
  assert.deepEqual(
    m.preds.map((q) => q.at),
    [1, 3, 9],
  );
  assert.deepEqual(calibration(m), [
    { conf: 75, n: 1, right: 1 },
    { conf: 95, n: 1, right: 0 },
  ]);
  assert.equal(overconfidence(calibration(m)), null);
  assert.deepEqual(merge(m, m), m);
});

test('the guide to scenarios is complete, and its example runs', () => {
  const guide = readFileSync(new URL('../docs/scenarios.md', import.meta.url), 'utf8');
  // Typed in the terminal, so the guide does not list them as things that happen.
  const typed = ['edit', 'commit', 'push', 'revert', 'resize', 'deletePod', 'cordon', 'drain', 'tf', 'shed', 'pooler'];
  typed.push('reboot', 'killQuery', 'purge', 'dropPoison', 'cleanDisk', 'renew', 'fixSolver');
  const rare = ['rebalance', 'door', 'service', 'crashPod'];
  for (const a of ACTIONS)
    if (![...typed, ...rare].includes(a))
      assert.ok(guide.includes(`\`${a}\``) || guide.includes(`"do": "${a}"`), `not in the guide: ${a}`);
  for (const k of Object.keys(defaultValues().web)) assert.ok(guide.includes(`\`${k}\``), `not in the guide: ${k}`);
  for (const k of Object.keys(defaultInfra())) assert.ok(guide.includes(`\`${k}\``), `not in the guide: ${k}`);
  const example = guide.match(/```json\n([\s\S]*?)```/)[1];
  const { wakeful, home } = desk();
  writeFileSync(join(home, 'g.json'), example);
  const out = JSON.parse(wakeful('sim', join(home, 'g.json'), '--keys', 'buy', '--every', '60', '--json'));
  assert.ok(out.rows[1][1] < 0.6 && out.rows.at(-1)[1] > 0.99, JSON.stringify(out.rows));
});
