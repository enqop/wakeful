// Experiments, the logbook, and free play with the simulator.

import { createInterface } from 'node:readline/promises';
import { ACTIONS, run, slice } from '../engine/index.js';
import { exec, clock } from '../shell/index.js';
import { spark } from '../shell/board.js';
import { EXPERIMENTS, byId, defaults } from '../content/experiments.js';
import { STAGES, LESSONS, ROUTE, lesson, question, stageOf } from '../content/path.js';
import { INCIDENTS } from '../content/incidents.js';
import { perform, truthOf, close, tidy } from '../content/lab.js';
import { calibration, due, firsts, overconfidence } from '../content/book.js';
import { incomplete, unfair } from '../content/desk.js';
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
      .flatMap((x) => x.split(','))
      .map((x) => {
        const [k, v] = x.split('=');
        return [k, v === 'true' ? true : v === 'false' ? false : Number.isNaN(Number(v)) ? v : Number(v)];
      }),
  );
  const known = Object.keys(e.knobs || {});
  const odd = Object.keys(set).find((k) => !known.includes(k));
  if (odd !== undefined)
    throw new Error(
      `"${odd}" is not a knob of ${e.id}. ${known.length ? `There is: ${known.map((k) => `${k} (${e.knobs[k].of.join(', ')})`).join('; ')}.` : 'It has none.'}`,
    );
  return set;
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

/** A lesson in letters. The pictures are in the browser. */
export function teach(o) {
  const b = files.book();
  const l = lesson(o._[1] || (b.here?.hash || '').replace('learn-', '') || LESSONS[0].id);
  if (!l) throw new Error(`No lesson called "${o._[1]}". See \`wakeful list\`.`);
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
    dim(`With pictures, and with questions to check yourself: wakeful start, then #learn-${l.id}`),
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
  if (p.type === 'number') say(`The answer: ${tidy(e, truthOf(e, r))} ${p.unit}.`);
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
  if (over !== null)
    say(
      '',
      wrap(
        over > 0.12
          ? 'You are surer than you should be.'
          : over < -0.12
            ? 'You know more than you give yourself credit for.'
            : 'When you say you are sure, you can be believed.',
      ),
    );
  if (back.length) say('', `Due for another look: ${back.map(([id]) => id).join(', ')}`);
}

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
      `What can be read: ${Object.keys(run({}, [], 1).series)
        .filter((k) => k !== 't0')
        .join(', ')}`,
    );
  const e = byId(name);
  const f = e ? { scn: e.scn({ ...defaults(e), ...settings(o, e) }), secs: e.secs } : files.load(name);
  const scn = f.scn || f;
  const bad = [...(scn.setup || []), ...(scn.events || [])].find((a) => !ACTIONS.includes(a.do));
  if (bad) throw new Error(`"${bad.do}" is not something that can happen here. One of: ${ACTIONS.join(', ')}`);
  const secs = Math.min(3600, Number(o.secs || f.secs || 300));
  const said = [];
  const acts = [];
  let w = null;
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
  const every = Number(o.every || Math.max(1, Math.round(secs / 20)));
  const rows = [];
  for (let t = 0; t < secs; t += every)
    rows.push([
      t,
      ...keys.map((k) => {
        const x = slice(w, k, t, t + every);
        return Number((x.reduce((a, b) => a + b, 0) / x.length).toPrecision(4));
      }),
    ]);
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
  const words1 = incomplete(inc);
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
