// Experiments, the logbook, and free play with the simulator.

import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { ACTIONS, run, slice } from '../engine/index.js';
import { exec, clock } from '../shell/index.js';
import { spark } from '../shell/board.js';
import { CHAPTERS, EXPERIMENTS, byId, defaults } from '../content/experiments.js';
import { INCIDENTS } from '../content/incidents.js';
import { perform, truthOf, close, tidy } from '../content/lab.js';
import { calibration, due, firsts, overconfidence } from '../content/book.js';
import { incomplete, unfair } from '../content/desk.js';
import * as files from './files.js';
import { bold, dim, green, json, red, say, words, wrap } from './say.js';

const experiment = (id) => {
  const e = byId(id);
  if (!e) throw new Error(`No experiment called "${id || ''}". See \`potoo list\`.`);
  return e;
};
const plain = (e, r, key) => slice(r.w, key, 0, e.secs);
const settings = (o) =>
  Object.fromEntries(
    []
      .concat(o.set || [])
      .flatMap((x) => x.split(','))
      .map((x) => {
        const [k, v] = x.split('=');
        return [k, v === 'true' ? true : v === 'false' ? false : Number.isNaN(Number(v)) ? v : Number(v)];
      }),
  );

export function list(o) {
  const b = files.book();
  const tried = new Map(firsts(b).map((p) => [p.id, p]));
  const closed = new Set(b.incidents.filter((x) => x.healed).map((x) => x.id));
  if (o.json)
    return json({
      experiments: EXPERIMENTS.map((e) => ({
        id: e.id,
        chapter: CHAPTERS.find((c) => c.n === e.ch).title,
        title: e.title,
        predicted: tried.has(e.id),
        right: tried.get(e.id)?.right,
      })),
      incidents: files.all().map((i) => ({ id: i.id, level: i.level, brief: i.brief, closed: closed.has(i.id) })),
    });
  for (const c of CHAPTERS) {
    say('', `${bold(c.title)}  ${dim(c.line)}`);
    for (const e of EXPERIMENTS.filter((x) => x.ch === c.n))
      say(`  ${tried.has(e.id) ? (tried.get(e.id).right ? green('✓') : '·') : ' '} ${e.id.padEnd(26)}${e.title}`);
  }
  say('', bold('Incidents'));
  for (const i of files.all())
    say(
      `  ${closed.has(i.id) ? green('✓') : ' '} ${i.id.padEnd(26)}${'!'.repeat(i.level).padEnd(5)}${i.title}${INCIDENTS.includes(i) ? '' : dim('  (yours)')}`,
    );
}

const question = (e) => {
  const p = e.predict;
  say('', bold(e.title), '', words(e.scene), '', words(e.ask), '');
  if (p.type === 'choice') p.options.forEach((x, i) => say(`  ${i + 1}  ${x}`));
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
        note: 'The outcome is withheld until there is a prediction: potoo try <id> --answer … --sure …',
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
      quiz: e.quiz,
      knobs: Object.fromEntries(Object.entries(e.knobs || {}).map(([k, v]) => [k, { label: v.label, of: v.of }])),
      real: e.real,
    });
  }
  question(e);
  if (!mine)
    return say(
      '',
      wrap(
        `You have not predicted this one yet, so the outcome stays closed. \`potoo try ${e.id}\`${e.predict.type === 'draw' ? ', or draw it in the browser' : ''}.`,
      ),
    );
  answer(e, perform(e));
}

export async function attempt(o) {
  const e = experiment(o._[1]);
  const p = e.predict;
  question(e);
  let v = o.answer;
  let sure = o.sure;
  if (p.type === 'draw' && v === undefined)
    say(
      '',
      wrap(
        `This one asks for a curve of "${p.label}", which is better drawn in the browser (potoo start, then #${e.id}). Here, say in your own words what it will do.`,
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
  // A curve in words cannot be marked fairly, so it does not count for or against you.
  if (right !== null) {
    b.preds.push({ id: e.id, type: p.type, conf: sure, right, said, first: !again, at: Date.now() });
    files.keepBook(b);
  }
  answer(e, r);
}

export function log(o) {
  const b = files.book();
  const cal = calibration(b);
  const f = firsts(b).filter((p) => byId(p.id));
  const over = overconfidence(cal);
  const back = due(b).filter(byId);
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
      dueForReview: back.map((id) => ({ id, question: byId(id).quiz.q })),
    });
  if (!f.length && !b.incidents.length)
    return say(
      'Nothing here yet. Every prediction you make is written down, with how sure you were. Try: potoo try one-in-ten',
    );
  say(
    `${f.length} of ${EXPERIMENTS.length} experiments predicted, ${f.filter((p) => p.right).length} called correctly. ${new Set(b.incidents.filter((x) => x.healed).map((x) => x.id)).size} incidents closed.`,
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
  if (back.length) say('', `Due for another look: ${back.join(', ')}`);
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
  const f = e
    ? { scn: e.scn({ ...defaults(e), ...settings(o) }), secs: e.secs }
    : JSON.parse(readFileSync(name === '-' ? 0 : name, 'utf8'));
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
  for (const k of keys) if (!w.series[k]) throw new Error(`There is no "${k}". \`potoo sim\` lists what can be read.`);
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
  if (!o._[1]) throw new Error('Which file? For example: potoo check .potoo/incidents/mine.json');
  const inc = files.find(o._[1]);
  if (!inc) throw new Error(`No incident called "${o._[1]}".`);
  const words1 = incomplete(inc);
  const facts = words1.length ? [] : unfair(inc);
  const all = [...words1, ...facts];
  if (!all.length)
    return say(
      green('Fair.'),
      wrap(
        `It does not end by itself, the answer ends it, and none of the ${inc.wrong?.length || 0} tempting wrong moves do. Play it: potoo page ${o._[1]}`,
      ),
    );
  say(
    red(`${all.length} ${all.length === 1 ? 'thing is' : 'things are'} not true yet:`),
    ...all.map((x) => wrap(`- ${x}`, '  ')),
  );
  process.exitCode = 1;
}
