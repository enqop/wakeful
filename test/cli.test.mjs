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
import { ACTIONS, defaultInfra, defaultValues, slice } from '../src/engine/index.js';

const bin = new URL('../bin/outagemedic.mjs', import.meta.url).pathname;
const hook = new URL('../.claude/hooks/sealed.mjs', import.meta.url).pathname;
const desk = () => {
  const OUTAGEMEDIC_HOME = mkdtempSync(join(tmpdir(), 'outagemedic-'));
  const env = { ...process.env, OUTAGEMEDIC_HOME };
  const outagemedic = (...args) => {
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
  return { home: OUTAGEMEDIC_HOME, outagemedic, seal };
};

test('an incident, one command at a time, from the page to the look back', () => {
  const { outagemedic, home } = desk();
  assert.match(outagemedic('look'), /FAILED[\s\S]*No incident is running/);
  assert.match(outagemedic('page', 'nobody-can-buy'), /PAGE .*Checkout is failing/);
  assert.match(outagemedic('ask', 'kubectl rollout undo deploy/catalog'), /would change the system/);
  assert.match(outagemedic('over'), /It is not over/);
  assert.match(outagemedic('call', 'catalog', 'release', '75'), /catalog, a new release, 75% sure/);
  assert.match(outagemedic('do', 'git revert HEAD~1'), /Revert "catalog 4.3.0/);
  assert.match(outagemedic('do', 'git push'), /main -> main/);
  assert.match(outagemedic('wait', '150'), /good requests 100%/);
  const end = JSON.parse(outagemedic('over', '--json'));
  assert.equal(end.recovered, true);
  assert.equal(end.hypothesisWas, 'yes');
  assert.match(end.moves[0].effect, /^saved/);
  assert.match(readFileSync(end.postmortem, 'utf8'), /## Timeline[\s\S]*`git push`[\s\S]*Recovered/);
  assert.ok(end.postmortem.startsWith(home));
  assert.equal(JSON.parse(outagemedic('log', '--json')).incidents.length, 1);
  // Looking back twice does not count twice.
  outagemedic('over');
  assert.equal(JSON.parse(outagemedic('log', '--json')).incidents.length, 1);
});

test('the path can be read in the terminal, and it knows where you are', () => {
  const { outagemedic } = desk();
  assert.match(outagemedic('list'), /1\. One computer[\s\S]*learn server[\s\S]*11\. On your own/);
  assert.match(outagemedic('learn', 'docker'), /What is Docker\?[\s\S]*container/);
  assert.match(outagemedic('learn', 'nonsense'), /^FAILED[\s\S]*No lesson/);
  const l = JSON.parse(outagemedic('learn', 'docker', '--json'));
  assert.equal(l.id, 'docker');
  const all = JSON.parse(outagemedic('list', '--json'));
  assert.equal(all.path.length, 11);
});

test('the outcome of an experiment is withheld until there is a prediction', () => {
  const { outagemedic } = desk();
  const before = outagemedic('show', 'three-tries', '--json');
  assert.equal(JSON.parse(before).predicted, false);
  assert.ok(!/whatHappened|"why"/.test(before));
  assert.match(
    outagemedic('try', 'three-tries', '--answer', '9', '--sure', '95'),
    /surprised you[\s\S]*The answer: 27 queries/,
  );
  assert.match(JSON.parse(outagemedic('show', 'three-tries', '--json')).whatHappened, /27/);
  const log = JSON.parse(outagemedic('log', '--json'));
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
  const { outagemedic, home } = desk();
  const f = join(home, 'mine.json');
  const mine = { ...INCIDENTS[0], id: 'mine' };
  writeFileSync(f, JSON.stringify(mine));
  assert.match(outagemedic('check', f), /^Fair/);
  writeFileSync(f, JSON.stringify({ ...mine, fix: mine.wrong[0].cmds }));
  assert.match(outagemedic('check', f), /does not end it/);
  writeFileSync(f, JSON.stringify({ ...mine, wrong: [{ say: 'Roll back', cmds: mine.fix }] }));
  assert.match(outagemedic('check', f), /listed as a wrong move, but it ends the incident/);
  writeFileSync(f, JSON.stringify({ ...mine, hints: [], scn: { events: [{ at: 1, do: 'magic' }] } }));
  assert.match(outagemedic('check', f), /"hints" needs at least 3[\s\S]*"magic" is not something/);
});

test('any scenario can be run and read', () => {
  const { outagemedic, home } = desk();
  const f = join(home, 's.json');
  writeFileSync(
    f,
    JSON.stringify({
      scn: { events: [{ at: 20, do: 'surge', x: 2, ramp: 5 }] },
      secs: 60,
      commands: [[30, 'kubectl scale deploy/web --replicas=9']],
    }),
  );
  const r = JSON.parse(outagemedic('sim', f, '--keys', 'rps,web.replicas', '--every', '20', '--json'));
  assert.deepEqual(r.keys, ['t', 'rps', 'web.replicas']);
  assert.ok(r.rows[2][1] > 1.8 * r.rows[0][1] && r.rows[1][2] > 6, JSON.stringify(r.rows));
  assert.match(outagemedic('sim', 'knee', '--set', 'pods=10'), /user\.p99/);
});

test('while an incident is running, its answer is sealed', () => {
  const { outagemedic, seal } = desk();
  const read = ['Read', { file_path: new URL('../src/content/incidents.js', import.meta.url).pathname }];
  assert.equal(seal(...read), '');
  outagemedic('page', 'very-quiet');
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
    ['Bash', { command: 'node bin/outagemedic.mjs ask "git show HEAD~1"' }],
    ['Bash', { command: 'cat src/content/experiments.js' }],
  ])
    assert.equal(seal(tool, input), '', JSON.stringify(input));
  outagemedic('over', '--give-up');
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
  const { outagemedic, home } = desk();
  writeFileSync(join(home, 'g.json'), example);
  const out = JSON.parse(outagemedic('sim', join(home, 'g.json'), '--keys', 'buy', '--every', '60', '--json'));
  assert.ok(out.rows[1][1] < 0.6 && out.rows.at(-1)[1] > 0.99, JSON.stringify(out.rows));
});
