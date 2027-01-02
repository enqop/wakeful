// Experiments, the logbook, and free play with the simulator.

import { createInterface } from 'node:readline/promises';
import { ACTIONS, run as simulate, slice } from '../engine/index.js';
import { exec, clock } from '../shell/index.js';
import { spark } from '../shell/board.js';
import { EXPERIMENTS, byId, defaults } from '../content/experiments.js';
import { STAGES, LESSONS, ROUTE, lesson, question, stageOf } from '../content/path.js';
import { INCIDENTS } from '../content/incidents.js';
import { accepted, perform, truthOf, close, tidy } from '../content/lab.js';
import { answered, calibration, due, firsts, overconfidence, TRUST, trust } from '../content/book.js';
import { incomplete, unfair } from '../content/desk.js';
import { mistakes } from './scenario.js';
import * as files from './files.js';
import { bold, dim, green, json, red, say, words, wrap } from './say.js';

const experiment = (id) => {
  const e = byId(id);
  if (!e) throw new Error(`No experiment called "${id || ''}". See \`wakeful list\`.`);
  return e;
};
const plain = (e, r, key) => slice(r.w, key, 0, e.secs);
const settings = (o, e) => {
  const set = Object.fromEntries(
    []
      .concat(o.set || [])
      .flatMap((x) => String(x === true ? '' : x).split(','))
      .map((x) => {
        const [, k, v] = /^([^=]+)=(.+)$/s.exec(x) ?? [];
        if (!k) throw new Error(`--set takes a knob and a value: --set ${Object.keys(e.knobs || {})[0] ?? 'knob'}=…`);
        return [k, v === 'true' ? true : v === 'false' ? false : Number.isNaN(Number(v)) ? v : Number(v)];
      }),
  );
  const known = Object.keys(e.knobs || {});
  const odd = Object.keys(set).find((k) => !known.includes(k));
  if (odd !== undefined)
    throw new Error(
      `"${odd}" is not a knob of ${e.id}. ${known.length ? `There is: ${known.map((k) => `${k} (${e.knobs[k].of.join(', ')})`).join('; ')}.` : 'It has none.'}`,
    );
  for (const [k, v] of Object.entries(set)) {
    const { of } = e.knobs[k];
    if (!of.includes(v) && !(typeof v === 'number' && v >= 0 && of.every((x) => typeof x === 'number')))
      throw new Error(`"${v}" does not fit the knob ${k}. Try one of: ${of.join(', ')}.`);
  }
  return set;
};
/** A number from the command line, or a sentence about it. */
const count = (o, name, usual, most) => {
  if (o[name] === undefined) return usual;
  const n = Number(o[name] === true ? NaN : o[name]);
  if (!Number.isInteger(n) || n < 1 || n > most) throw new Error(`--${name} is a whole number from 1 to ${most}.`);
  return n;
};

/** Done, for each place on the path. */
function progress(b) {
  const tried = new Map(firsts(b).map((p) => [p.id, p]));
  const closed = new Set(b.incidents.filter((x) => x.healed).map((x) => x.id));
  return (x) =>
    x.kind === 'try'
      ? tried.get(x.id)
      : x.kind === 'call'
        ? closed.has(x.id) || undefined
        : b.quiz[x.hash] || undefined;
}
const titleOf = (x) =>
  ({
    lesson: () => lesson(x.id).title,
    check: () => 'Do you know this? The check for this stage',
    try: () => byId(x.id).title,
    call: () => INCIDENTS.find((i) => i.id === x.id).title,
  })[x.kind]();

export function list(o) {
  const b = files.book();
  const done = progress(b);
  const mine = files.all().filter((i) => !INCIDENTS.includes(i));
  if (o.json)
    return json({
      here: b.here?.hash,
      path: STAGES.map((s) => ({
        stage: s.n,
        name: s.name,
        about: s.line,
        items: ROUTE.filter((x) => x.stage === s).map((x) => ({
          kind: { try: 'experiment', call: 'incident' }[x.kind] || x.kind,
          id: x.id,
          title: titleOf(x),
          done: !!done(x),
          right: done(x)?.right,
          level: x.kind === 'call' ? INCIDENTS.find((i) => i.id === x.id).level : undefined,
        })),
      })),
      yours: mine.map((i) => ({ id: i.id, level: i.level, brief: i.brief })),
    });
  const mark = (d) => (d ? (d.right === false ? '·' : green('✓')) : ' ');
  for (const s of STAGES) {
    say('', `${bold(`${s.n}. ${s.name}`)}  ${dim(s.line)}`);
    for (const x of ROUTE.filter((r) => r.stage === s))
      say(
        `  ${mark(done(x))} ${{ lesson: 'learn', check: '', try: 'try', call: 'page' }[x.kind].padEnd(6)}${(x.kind === 'check' ? '' : x.id).padEnd(26)}${titleOf(x)}`,
      );
  }
  if (mine.length) say('', bold('Your own incidents'));
  for (const i of mine) say(`  ${mark(done({ kind: 'call', id: i.id }))} page  ${i.id.padEnd(26)}${i.title}`);
  say('', dim('Lessons have pictures, so they are best in the browser: wakeful start'));
}

/** The lesson to go on with: the one that was read last, or the next one that has not been answered. */
function now(b) {
  const at = LESSONS.findIndex((l) => `learn-${l.id}` === b.here?.hash);
  const open = (l) => !b.quiz[`learn-${l.id}`];
  return (LESSONS.slice(Math.max(0, at)).find(open) || LESSONS.find(open) || LESSONS[0]).id;
}
/** What comes after a place on the path, as a command. The checks of a stage are only in the browser. */
function onward(hash) {
  const i = ROUTE.findIndex((x) => x.hash === hash);
  const n = ROUTE.slice(i + 1).find((x) => x.kind !== 'check');
  if (!n) return null;
  const run = `wakeful ${{ lesson: 'learn', try: 'try', call: 'page' }[n.kind]} ${n.id}`;
  return { run, line: `Next: ${titleOf(n)}\n  ${run}` };
}
/** The questions of the lesson, one after the other. Null if somebody would rather not. */
async function quiz(l) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const gone = new Promise((r) => rl.once('close', () => r(null)));
  const picked = [];
  say('', bold('Did it stick?'), dim('A number, or just Enter to leave it for another time.'));
  for (const c of l.check) {
    say('', words(c.q), '', ...c.of.map(([x], i) => words(`${i + 1}  ${x}`, '  ')), '');
    let k;
    do {
      const text = await Promise.race([rl.question('Which one?  '), gone]);
      if (!text?.trim()) {
        rl.close();
        return null;
      }
      k = Number(text) - 1;
    } while (!c.of[k]);
    picked.push(k);
    say(verdict(c, k));
  }
  rl.close();
  return picked;
}
const verdict = (c, k) =>
  words(
    `${k === c.a ? green('Right.') : red('Not quite.')} ${c.of[k][1].replace(/^Yes[.:,] ?/, '')}${k === c.a ? '' : ` The better answer: “${c.of[c.a][0]}”.`}`,
  );

/** A lesson in letters. The pictures are in the browser. */
export async function teach(o) {
  const b = files.book();
  const l = lesson(o._[1] || now(b));
  if (!l) throw new Error(`No lesson called "${o._[1]}". See \`wakeful list\`.`);
  const mark = (picked) => {
    const rights = l.check.map((c, i) => c.a === picked[i]);
    const book = files.book();
    answered(book, `learn-${l.id}`, rights);
    files.keepBook(book);
    return rights;
  };
  const after = (rights) => [
    '',
    wrap(
      rights.every(Boolean)
        ? 'All right. One of these comes back in a few days, just when you begin to forget it.'
        : 'What you missed comes back tomorrow.',
    ),
    '',
    onward(`learn-${l.id}`)?.line ?? '',
  ];
  if (o.answer !== undefined) {
    const picked = String(o.answer)
      .split(',')
      .map((x) => Number(x) - 1);
    if (picked.length !== l.check.length || picked.some((k, i) => !l.check[i].of[k]))
      throw new Error(
        `"${l.title}" has ${l.check.length} questions, so --answer takes ${l.check.length} numbers: --answer ${l.check.map(() => 1).join(',')}`,
      );
    const rights = mark(picked);
    if (o.json) return json({ id: l.id, right: rights, next: onward(`learn-${l.id}`)?.run });
    return say(...l.check.flatMap((c, i) => ['', words(c.q), verdict(c, picked[i])]), ...after(rights));
  }
  const real = []
    .concat(l.bench || [])
    .map((x) => ({ file: x.file, about: x.lead, versions: x.rungs.map((r) => ({ name: r.name, why: r.why })) }));
  if (b.here?.hash !== `learn-${l.id}`) files.keepBook({ ...b, here: { hash: `learn-${l.id}`, at: Date.now() } });
  if (o.json)
    return json({
      id: l.id,
      stage: stageOf(l.id).name,
      title: l.title,
      problem: l.problem,
      idea: l.is,
      like: l.like,
      files: real,
      mixedUp: l.mix,
      questions: l.check.map((c) => ({ q: c.q, options: c.of.map((x) => x[0]) })),
      inTheirWords: { asked: l.explain.q, theyWrote: b.said?.[l.id]?.text || null, shouldContain: l.explain.points },
      commandsToTry: l.own?.cmds,
      page: `#learn-${l.id}`,
    });
  say('', bold(l.title), '', words(l.problem), '', ...l.is.map((x) => `${words(x)}\n`));
  if (l.like) say(words(l.like), '');
  for (const f of real)
    say(`${bold(f.file)}`, ...f.versions.map((v, i) => words(`${i + 1}. ${v.name}: ${v.why}`, '  ')), '');
  if (l.own)
    say(
      bold('On your own computer'),
      words(l.own.needs),
      ...l.own.cmds.map(([c, t]) => `  ${c}\n${words(t, '      ')}`),
      '',
    );
  say(
    words(`${l.explain.q} Say it aloud. Then compare: ${l.explain.points.join('; ')}.`),
    '',
    `${bold('In short')}  ${words(l.short)}`,
    '',
    dim(`With pictures: wakeful start, then #learn-${l.id}`),
  );
  if (process.stdin.isTTY && process.stdout.isTTY) {
    const picked = await quiz(l);
    if (picked) return say(...after(mark(picked)));
    return say('', onward(`learn-${l.id}`)?.line ?? '');
  }
  say(
    '',
    bold('Did it stick?'),
    ...l.check.flatMap((c, i) => [
      '',
      words(`${i + 1}. ${c.q}`),
      ...c.of.map(([x], k) => words(`${k + 1}  ${x}`, '     ')),
    ]),
    '',
    `Answer with one number for each: wakeful learn ${l.id} --answer ${l.check.map(() => 1).join(',')}`,
    onward(`learn-${l.id}`)?.line ?? '',
  );
}

const ask = (e) => {
  const p = e.predict;
  say('', bold(e.title), '', words(e.scene), '', words(e.ask), '');
  if (p.type === 'choice') p.options.forEach((x, i) => say(`  ${i + 1}  ${x}`));
  if (e.knobs)
    say(
      '',
      dim(
        `Afterwards you can change it: wakeful sim ${e.id} --set ${Object.entries(e.knobs)
          .map(([k, v]) => `${k}=${v.of.at(-1)}`)
          .join(' or ')}`,
      ),
    );
  if (p.type === 'number') say(`  A number of ${p.unit}, between ${p.min} and ${p.max}.`);
};
function answer(e, r) {
  const p = e.predict;
  const keys = e.chart.keys.slice(0, 3);
  const top = e.chart.max || Math.max(...keys.flatMap(([k]) => plain(e, r, k)), 1e-9);
  say('', ...keys.map(([k, n]) => `  ${spark(plain(e, r, k), 0, top, 60)}  ${n}`), '');
  if (p.type === 'choice') say(wrap(`The answer: ${p.options[p.answer]}.`));
  if (p.type === 'number') {
    const [lo, hi] = accepted(e, truthOf(e, r));
    say(
      `The answer: ${tidy(e, truthOf(e, r))} ${p.unit}. ${lo === hi ? 'Only that' : `Anything from ${lo} to ${hi}`} counts as right.`,
    );
  }
  say(words(e.tell(r)), '', bold('Why'), ...e.why.map((x) => `${words(x)}\n`));
  if (e.lesson) say(words(e.lesson), '');
  say(bold('On a real system'), ...e.real.map(([c, n]) => `  ${c}\n${words(n, '      ')}`));
}

/** The question. What happens only after there is a prediction: that is the whole point. */
export function show(o) {
  const e = experiment(o._[1]);
  const mine = firsts(files.book()).find((p) => p.id === e.id);
  if (o.json) {
    const q = {
      id: e.id,
      title: e.title,
      scene: e.scene,
      ask: e.ask,
      predict: {
        type: e.predict.type,
        options: e.predict.options,
        unit: e.predict.unit,
        min: e.predict.min,
        max: e.predict.max,
      },
    };
    if (!mine)
      return json({
        ...q,
        predicted: false,
        note: 'The outcome is withheld until there is a prediction: wakeful try <id> --answer … --sure …',
      });
    const r = perform(e);
    return json({
      ...q,
      predicted: true,
      prediction: mine,
      answer:
        e.predict.type === 'choice'
          ? e.predict.options[e.predict.answer]
          : e.predict.type === 'number'
            ? tidy(e, truthOf(e, r))
            : 'a curve',
      whatHappened: e.tell(r),
      why: e.why,
      quiz: { q: e.quiz.q, options: e.quiz.of.map(([x, why]) => ({ option: x, why })), answer: e.quiz.of[e.quiz.a][0] },
      knobs: Object.fromEntries(Object.entries(e.knobs || {}).map(([k, v]) => [k, { label: v.label, of: v.of }])),
      real: e.real,
    });
  }
  ask(e);
  if (!mine)
    return say(
      '',
      wrap(
        `You have not predicted this one yet, so the outcome stays closed. \`wakeful try ${e.id}\`${e.predict.type === 'draw' ? ', or draw it in the browser' : ''}.`,
      ),
    );
  answer(e, perform(e));
}

export async function attempt(o) {
  const e = experiment(o._[1]);
  const p = e.predict;
  ask(e);
  let v = o.answer;
  let sure = o.sure;
  if (p.type === 'draw' && v === undefined)
    say(
      '',
      wrap(
        `This one asks for a curve of "${p.label}", which is better drawn in the browser (wakeful start, then #${e.id}). Here, say in your own words what it will do.`,
      ),
    );
  if (v === undefined || sure === undefined) {
    if (!process.stdin.isTTY) throw new Error('Say it first: --answer <your answer> --sure <25|50|75|95>');
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    say('');
    while (v === undefined || v === '' || (p.type !== 'draw' && !Number.isFinite(Number(v))))
      v = (await rl.question('What do you think?  ')).trim();
    while (!(Number(sure) > 0 && Number(sure) <= 100)) sure = (await rl.question('How sure, in percent?  ')).trim();
    rl.close();
  }
  sure = Number(sure);
  if (!(sure > 0 && sure <= 100)) throw new Error('--sure is a percentage');
  const r = perform(e);
  let right = null;
  let said = v;
  if (p.type === 'choice') {
    const i = Number(v) - 1;
    if (!p.options[i]) throw new Error(`--answer is a number from 1 to ${p.options.length}`);
    right = i === p.answer;
    said = p.options[i];
  } else if (p.type === 'number') {
    said = Number(v);
    if (!(said > 0)) throw new Error('--answer is a number');
    right = close(e, said, truthOf(e, r));
  }
  const b = files.book();
  const again = b.preds.some((x) => x.id === e.id);
  say(
    '',
    `You said: ${said}${p.type === 'number' ? ` ${p.unit}` : ''}, ${sure}% sure. ${right === null ? 'Compare it with this:' : right ? green('You called it.') : red('It surprised you.')}`,
  );
  // A curve in words cannot be marked fairly. It is kept, with `right: null`, and counts neither for nor against you.
  b.preds.push({ id: e.id, type: p.type, conf: sure, right, said, first: !again, at: Date.now() });
  files.keepBook(b);
  answer(e, r);
}

export function log(o) {
  const b = files.book();
  const cal = calibration(b);
  const f = firsts(b).filter((p) => byId(p.id));
  const over = overconfidence(cal);
  const back = due(b)
    .map((id) => [id, question(id, b.quiz[id].step)?.q])
    .filter(([, q]) => q);
  const taught = LESSONS.filter((l) => b.quiz[`learn-${l.id}`]);
  if (o.json)
    return json({
      predictions: f.map((p) => ({
        id: p.id,
        title: byId(p.id).title,
        sure: p.conf,
        right: p.right,
        said: p.said,
        on: new Date(p.at).toISOString().slice(0, 10),
      })),
      incidents: b.incidents.map((i) => ({ ...i, at: new Date(i.at).toISOString().slice(0, 10) })),
      calibration: cal,
      overconfidence: over,
      trust: trust(cal),
      dueForReview: back.map(([id, q]) => ({ id, question: q })),
      here: b.here?.hash,
      lessons: taught.map((l) => ({ id: l.id, right: b.quiz[`learn-${l.id}`].right })),
      inTheirWords: Object.entries(b.said || {})
        .filter(([id]) => lesson(id))
        .map(([id, x]) => ({ lesson: id, asked: lesson(id).explain.q, wrote: x.text })),
    });
  if (!f.length && !b.incidents.length && !taught.length)
    return say(
      'Nothing here yet. Every prediction you make is written down, with how sure you were. Begin with: wakeful learn',
    );
  say(
    `${taught.length} of ${LESSONS.length} lessons. ${f.length} of ${EXPERIMENTS.length} experiments predicted, ${f.filter((p) => p.right).length} called correctly. ${new Set(b.incidents.filter((x) => x.healed).map((x) => x.id)).size} incidents closed.`,
    '',
  );
  for (const c of cal) say(`  When ${String(c.conf).padStart(3)}% sure, right ${c.right} of ${c.n} times.`);
  if (over !== null) say('', wrap(TRUST[trust(cal)]));
  if (back.length) say('', `Due for another look: ${back.map(([id]) => id).join(', ')}`);
}

const commands = (xs) =>
  Array.isArray(xs) &&
  xs.every((x) => Array.isArray(x) && Number.isInteger(x[0]) && x[0] >= 0 && typeof x[1] === 'string');
/**
 * Free play. A scenario is JSON: { scn: { setup, events }, secs, commands: [[60, "kubectl …"]] }.
 * An experiment's name works too, with other knob settings.
 */
export function sim(o) {
  const name = o._[1];
  if (!name)
    return say(
      `What can happen: ${ACTIONS.join(', ')}. How to write one: docs/scenarios.md`,
      '',
      `What can be read: ${Object.keys(simulate({}, [], 1).series)
        .filter((k) => k !== 't0')
        .join(', ')}`,
    );
  const e = byId(name);
  const f = e ? { scn: e.scn({ ...defaults(e), ...settings(o, e) }), secs: e.secs } : files.load(name);
  const scn = f?.scn || f;
  const wrong = mistakes(scn);
  if (f?.commands !== undefined && !commands(f.commands))
    wrong.push('"commands" is a list of a second and a command: [[60, "kubectl get pods"]]');
  if (wrong.length) throw new Error(`This scenario cannot run:\n${wrong.map((x) => wrap(`- ${x}`, '  ')).join('\n')}`);
  const secs = o.secs === undefined && f.secs > 0 ? Math.min(3600, Math.round(f.secs)) : count(o, 'secs', 300, 3600);
  const said = [];
  const acts = [];
  let w = null;
  const run = (...a) => {
    try {
      return simulate(...a);
    } catch (e) {
      throw new Error(
        `This scenario stopped halfway: ${e instanceof TypeError ? 'something in it points at a part that does not exist' : e.message}. docs/scenarios.md says what each action takes.`,
      );
    }
  };
  for (const [t, line] of [...(f.commands || [])].sort((a, b) => a[0] - b[0])) {
    w = run(scn, acts, t);
    const r = exec(w, line, {});
    said.push({ t, line, out: r.out });
    for (const a of r.acts) acts.push({ at: t, line, ...a });
  }
  w = run(scn, acts, secs);
  const keys = String(o.keys || (e ? e.chart.keys.map(([k]) => k).join() : 'good,rps,user.p99,web.busy,db.util')).split(
    ',',
  );
  for (const k of keys)
    if (!w.series[k]) throw new Error(`There is no "${k}". \`wakeful sim\` lists what can be read.`);
  const every = count(o, 'every', Math.max(1, Math.round(secs / 20)), 3600);
  const rows = [];
  for (let t = 0; t < secs; t += every)
    rows.push([
      t,
      ...keys.map((k) => {
        const x = slice(w, k, t, t + every);
        return Number((x.reduce((a, b) => a + b, 0) / x.length).toPrecision(4));
      }),
    ]);
  const odd = keys.find((_, i) => rows.some((x) => !Number.isFinite(x[i + 1])));
  if (odd) throw new Error(`"${odd}" is not a number in this run. Look for a value in the scenario that is not one.`);
  if (o.json) return json({ keys: ['t', ...keys], rows, commands: said });
  for (const x of said) say(dim(`${clock(x.t)} $ ${x.line}`), x.out, '');
  const wide = ['t', ...keys].map((k, i) => Math.max(k.length, ...rows.map((r) => String(r[i]).length)) + 2);
  say(
    ['t', ...keys].map((k, i) => k.padStart(wide[i])).join(''),
    ...rows.map((r) => r.map((x, i) => String(x).padStart(wide[i])).join('')),
  );
}

/** Is a new incident fair? Played to the end in every way it describes. */
export function check(o) {
  if (!o._[1]) throw new Error('Which file? For example: wakeful check .wakeful/incidents/mine.json');
  const inc = files.find(o._[1]);
  if (!inc) throw new Error(`No incident called "${o._[1]}".`);
  const words1 = [...new Set([...incomplete(inc), ...(inc.scn ? mistakes(inc.scn) : [])])];
  const facts = words1.length ? [] : unfair(inc);
  const all = [...words1, ...facts];
  if (!all.length)
    return say(
      green('Fair.'),
      wrap(
        `It does not end by itself, the answer ends it, and none of the ${inc.wrong?.length || 0} tempting wrong moves do. Play it: wakeful page ${o._[1]}`,
      ),
    );
  say(
    red(`${all.length} ${all.length === 1 ? 'thing is' : 'things are'} not true yet:`),
    ...all.map((x) => wrap(`- ${x}`, '  ')),
  );
  process.exitCode = 1;
}
