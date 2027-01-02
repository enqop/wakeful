// Incidents in the terminal: with a running clock for a person, or one command
// at a time for a script, a colleague, or Claude Code.

import { createInterface, clearLine, cursorTo } from 'node:readline';
import { existsSync } from 'node:fs';
import { slice } from '../engine/index.js';
import { complete, clock } from '../shell/index.js';
import { board, readings, spark } from '../shell/board.js';
import { Session, running } from '../content/session.js';
import { PLACES, CAUSES } from '../content/incidents.js';
import { LIMIT, whatIf, movesOf, damage, amount, judge, named, placeName, causeName, draft } from '../content/desk.js';
import { byId } from '../content/experiments.js';
import * as files from './files.js';
import { amber, bold, dim, green, json, line as lineOf, red, say, typed, words, wrap } from './say.js';

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const since = (s) => `${s.clock}, ${mmss(s.w.t - s.paged)} since the page`;
const keep = (s, file) => files.keepSession({ ...s.save(), file: file || null });

/** The incident being worked on, wherever that is happening. */
export function current({ over = false, old = false } = {}) {
  const saved = files.session();
  if (saved && !saved.over && !over && !old && !running(saved))
    throw new Error(
      `Nobody has touched "${files.find(saved.file || saved.id)?.title || saved.id}" for some hours. \`wakeful resume\` goes on with it, \`wakeful page --new\` begins another one.`,
    );
  if (!saved || (!over && saved.over))
    throw new Error('No incident is running. Start one with `wakeful page`, or in the browser with `wakeful start`.');
  const inc = files.find(saved.file || saved.id);
  if (!inc) throw new Error(`The incident "${saved.id}" is not here any more.`);
  try {
    return { s: new Session(inc, saved), saved, inc };
  } catch {
    throw new Error('The incident was saved, but the file is damaged. `wakeful page --new` begins another one.');
  }
}
/** Changes are for the terminal that owns the incident. The browser keeps its own clock. */
function mine(o) {
  const c = current(o);
  if (c.saved.by === 'browser')
    throw new Error(
      'This incident is being worked on in the browser. From here you can look (`wakeful look`, `wakeful ask`), not act.',
    );
  return c;
}

export function choose(name, level) {
  if (name) {
    const x = files.find(name);
    if (!x) throw new Error(`No incident called "${name}". See \`wakeful list\`.`);
    return x;
  }
  const closed = new Set(
    files
      .book()
      .incidents.filter((x) => x.healed)
      .map((x) => x.id),
  );
  const pool = files.all().filter((x) => !level || x.level === Number(level));
  const open = pool.filter((x) => !closed.has(x.id)).sort((a, b) => a.level - b.level);
  const next = (open.length ? open : pool).filter((x, _, a) => x.level === a[0].level);
  if (!next.length) throw new Error('There is no incident at that level.');
  return next[Math.floor(Math.random() * next.length)];
}

const opening = (inc, s) =>
  say('', `${red(inc.calm ? 'MESSAGE' : 'PAGE')}  ${bold(s.clock)}  ${inc.page}`, '', words(inc.brief), '');

/** The post-mortems so far, newest first. */
export function drafts() {
  const xs = files.postmortems();
  say(...(xs.length ? xs : ['None yet. Closing an incident writes the first draft of one.']));
}

export async function page(o) {
  const open = files.session();
  // One of your own waits as long as you like. One in the browser is kept there anyway.
  if (open && !open.over && (open.by !== 'browser' || running(open)) && !o.new) {
    const was = files.find(open.file || open.id);
    throw new Error(
      open.by === 'browser'
        ? `You are still in "${was?.title || open.id}", in the browser. Close it there, or start another one here with \`wakeful page --new\`.`
        : `You are still in "${was?.title || open.id}". \`wakeful resume\` goes back to it, \`wakeful over --give-up\` closes it and shows the answer, \`wakeful page --new\` drops it.`,
    );
  }
  const inc = choose(o._[1], o.level);
  const file = /\.json$/.test(o._[1] || '') ? o._[1] : null;
  const s = new Session(inc);
  keep(s, file);
  opening(inc, s);
  if (process.stdin.isTTY && process.stdout.isTTY && !o.steps) return live(s, file);
  const todo = [
    ['wakeful look', 'the board'],
    ['wakeful do "kubectl get pods"', 'run a command (`do help` lists them)'],
    ['wakeful wait 30', 'let time pass'],
    ['wakeful call <where> <what> 75', 'write down what you think it is, and how sure you are'],
    ['wakeful hint', 'one of three'],
    ['wakeful over', 'close it and look back'],
  ];
  say(
    'Time stands still until you do something. Each command takes 5 seconds.',
    '',
    ...todo.map(([c, t]) => `  ${typed(c).padEnd(46)}${t}`),
  );
}

export function look(o) {
  const { s, saved, inc } = current();
  if (o.json)
    return json({
      incident: {
        id: inc.id,
        page: inc.page,
        brief: inc.brief,
        sincePage: s.w.t - s.paged,
        where: saved.by,
        hypothesis: s.hyp,
        hintsUsed: s.hints,
        notes: s.notes.map(([t, x]) => [clock(t), x]),
        typed: s.typed.map(([t, x]) => [clock(t), x]),
      },
      ...readings(s.w),
    });
  say(`${since(s)}${saved.by === 'browser' ? ' (being worked on in the browser)' : ''}`, '', board(s.w));
  if (s.hyp)
    say('', wrap(`Written down: ${placeName(s.hyp.where)}, ${causeName(s.hyp.cause)}, ${s.hyp.conf}% sure.`, '  '));
  if (o.typed)
    say('', 'Typed so far:', ...(s.typed.length ? s.typed.map(([t, x]) => `  ${clock(t)}  ${x}`) : ['  nothing yet']));
}

export function ask(o) {
  const { s } = current();
  const r = s.run(lineOf(o._.slice(1)), true);
  say(r.out);
  if (r.bad) process.exitCode = 1;
}

export function run(o) {
  const line = lineOf(o._.slice(1));
  if (!line) throw new Error('Which command? For example: wakeful do "kubectl get pods"');
  const { s, saved } = mine();
  const r = s.run(line);
  say(r.out);
  s.wait(5);
  keep(s, saved.file);
  if (r.bad) process.exitCode = 1;
}

export function wait(o) {
  const n = Number(o._[1] ?? 30);
  if (!(n > 0)) throw new Error('How many seconds? For example: wakeful wait 30');
  const { s, saved } = mine();
  s.wait(Math.min(600, Math.round(n)));
  keep(s, saved.file);
  say(`${since(s)}`, '', board(s.w));
}

const LISTS = () =>
  `Where it starts:\n${PLACES.map(([k, n]) => `  ${k.padEnd(10)}${n}`).join('\n')}\n\nWhat it is:\n${CAUSES.map(([k, n]) => `  ${k.padEnd(10)}${n}`).join('\n')}\n\nFor example: wakeful call db limit 75`;
function hypothesis(s, args) {
  const [a, b, c] = args;
  const conf = parseInt(c, 10);
  if (!PLACES.some(([k]) => k === a) || !CAUSES.some(([k]) => k === b) || !(conf > 0 && conf <= 100))
    throw new Error(LISTS());
  s.call(a, b, conf);
  return `Written down at ${s.clock}: ${placeName(a)}, ${causeName(b)}, ${conf}% sure. Change it whenever you learn something.`;
}
export function call(o) {
  if (o._.length < 2) return say(LISTS());
  const { s, saved } = mine();
  say(hypothesis(s, o._.slice(1)));
  keep(s, saved.file);
}
export function note(o) {
  const text = o._.slice(1).join(' ').trim();
  if (!text) throw new Error('What should it say?');
  const { s, saved } = mine();
  s.note(text);
  keep(s, saved.file);
  say(`${s.clock}  ${text}`);
}
export function hint() {
  const { s, saved } = mine();
  say(words(s.hint() || 'There are no more hints. `wakeful over --give-up` shows the answer.'));
  keep(s, saved.file);
}

export function over(o) {
  const { s, saved, inc } = current({ over: true });
  if (!s.over && saved.by === 'browser') throw new Error('Close it in the browser first. The look back is there too.');
  if (!s.over && s.healed === null && !o['give-up'])
    throw new Error(
      `It is not over: ${Math.round((slice(s.w, 'good').at(-1) ?? 0) * 100)}% of requests are good, and visitors have to be fine for 45 seconds. To stop here and see the answer: wakeful over --give-up`,
    );
  debrief(s, saved.file, o);
}

/** What happened, what it cost, and which moves mattered. */
function debrief(s, file, o = {}) {
  const { inc, w, paged } = s;
  const to = w.t;
  const you = damage(inc, w, paged, to);
  const nothing = damage(inc, whatIf(inc, [], to), paged, to);
  const verdict = named(inc, s.hyp);
  const moves = movesOf(s.acts).map((m) => ({ at: m.at, line: m.line, effect: judge(inc, s.acts, m, you, paged, to) }));
  const f = s.over ? files.postmortem(inc.id, true) : files.postmortem(inc.id);
  if (!s.over) {
    s.over = true;
    keep(s, file);
    const b = files.book();
    b.incidents.push({
      id: inc.id,
      healed: s.healed !== null,
      secs: s.healed === null ? null : s.healed - paged,
      cost: you,
      nothing,
      conf: s.hyp?.conf,
      where: s.hyp?.where,
      cause: s.hyp?.cause,
      named: verdict === 'yes',
      hints: s.hints,
      at: Date.now(),
    });
    files.keepBook(b);
  }
  if (!existsSync(f))
    files.write(f, `${draft(inc, w, { paged, healed: s.healed, moves: movesOf(s.acts), notes: s.notes })}\n`);
  if (o.json)
    return json({
      id: inc.id,
      title: inc.title,
      page: inc.page,
      recovered: s.healed !== null,
      secondsToRecover: s.healed === null ? null : s.healed - paged,
      cost: amount(inc, you),
      costOfDoingNothing: amount(inc, nothing),
      hypothesis: s.hyp,
      hypothesisWas: verdict,
      hintsUsed: s.hints,
      moves: moves.map((m) => ({ at: clock(m.at), line: m.line, effect: m.effect[1] })),
      typed: s.typed.map(([t, x]) => [clock(t), x]),
      notes: s.notes.map(([t, x]) => [clock(t), x]),
      whatItWas: inc.what,
      theClue: inc.tell,
      lesson: inc.lesson,
      preventions: inc.prevent,
      postmortem: f,
    });

  say('', bold(s.healed === null ? inc.title : `Over in ${mmss(s.healed - paged)}`), '');
  say(
    wrap(
      inc.metric
        ? `Emails waited ${amount(inc, you)}. Doing nothing: ${amount(inc, nothing)}.`
        : `Visitors lost the equivalent of ${amount(inc, you)} of complete outage. Doing nothing would have cost ${amount(inc, nothing)}.`,
    ),
  );
  if (!s.hyp)
    say(
      wrap(
        'You did not write down what you thought it was. Next time, do it before the first command that changes anything.',
      ),
    );
  else
    say(
      wrap(
        `You wrote ${placeName(s.hyp.where)}, ${causeName(s.hyp.cause)}, ${s.hyp.conf}% sure. ${verdict === 'yes' ? 'That is right.' : `${verdict === 'half' ? 'Half of that is right. ' : ''}It was ${placeName(inc.where[0])}, ${causeName(inc.cause[0])}.`}`,
      ),
    );
  if (moves.length) {
    say(
      '',
      bold('Which of your moves mattered?'),
      dim('Each one was tested by replaying the whole incident without it.'),
    );
    const ink = { good: green, bad: red, no: dim };
    for (const m of moves) say(`  ${clock(m.at)}  ${m.line}`, `            ${ink[m.effect[0]](m.effect[1])}`);
  }
  say(
    '',
    bold('What it was'),
    words(inc.what),
    '',
    bold('The clue'),
    words(inc.tell),
    '',
    bold('One good answer'),
    ...inc.fix.map(([, c]) => `  ${c.replace(/\{\w+:([^}]+)\}/, '<$1>')}`),
  );
  say(
    '',
    bold('So that it does not come back'),
    ...inc.prevent.map((x) => words(x, '    ').replace(/^ {4}/, '  - ')),
    '',
    words(inc.lesson),
  );
  if (inc.next?.length)
    say('', `The ideas behind it: ${inc.next.map((x) => `${byId(x)?.title || x} (wakeful try ${x})`).join(', ')}`);
  say(
    '',
    `Your post-mortem has its timeline filled in: ${f}`,
    'The rest is yours to write. In Claude Code, /postmortem reads it the way a good reviewer would.',
  );
}

// --- with a clock ---------------------------------------------------------------

function live(s, file) {
  const inc = s.inc;
  say(
    dim(
      `The clock is running. Besides the usual commands (help): look, call, note, hint, wait 30, pause, over. Ctrl+C leaves.`,
    ),
    '',
  );
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
    completer: (l) => {
      const r = complete(s.w, l);
      return r.line !== l ? [[r.line], l] : [r.hits, l.split(/\s+/).at(-1)];
    },
  });
  let paused = false;
  let asked = false;
  let skipping = false;
  let seen = new Set(
    Object.values(s.w.alerts)
      .filter((a) => a.firing !== null)
      .map((a) => a.name),
  );
  const prompt = () => {
    rl.setPrompt(`${dim(s.clock)} ${s.sh.host ? s.sh.host.replace('ip-', '') : 'on-call'} $ `);
    rl.prompt(true);
  };
  /** Something happened while you were typing: print it above the line you are on. */
  const above = (text) => {
    clearLine(process.stdout, 0);
    cursorTo(process.stdout, 0);
    console.log(text);
    if (!skipping) prompt();
  };
  return new Promise((done) => {
    const end = () => {
      clearInterval(timer);
      rl.close();
      done();
    };
    const beat = () => {
      if (paused || s.over) return;
      s.step();
      const firing = Object.values(s.w.alerts).filter((a) => a.firing !== null);
      for (const a of firing)
        if (!seen.has(a.name)) above(`${a.page ? red('PAGE') : amber('ticket')}  ${s.clock}  ${a.say}`);
      seen = new Set(firing.map((a) => a.name));
      if (s.healed !== null && !asked && s.w.t - s.healed >= 5) {
        asked = true;
        above(
          green(`${inc.over || 'Visitors have been fine for 45 seconds.'} Is it really over? Type over to close it.`),
        );
      }
      if (s.healed === null) asked = false;
      if (s.w.t % 5 === 0) keep(s, file);
      if (s.w.t >= LIMIT) {
        above('Half an hour has passed. Here is what it was.');
        debrief(s, file);
        end();
      }
    };
    const timer = setInterval(beat, 1000);
    rl.on('line', (raw) => {
      const line = raw.trim();
      const [c, ...a] = line.split(/\s+/);
      try {
        if (!line) {
          /* just a new prompt */
        } else if (c === 'look' || c === 'board') say('', since(s), '', board(s.w), '');
        else if (c === 'call') say(hypothesis(s, a));
        else if (c === 'note') s.note(a.join(' '));
        else if (c === 'hint') say(words(s.hint() || 'There are no more hints.'));
        else if (c === 'wait') {
          skipping = true;
          for (let i = 0; i < Math.min(300, Number(a[0]) || 30); i++) beat();
          skipping = false;
          say(spark(slice(s.w, 'good', s.w.t - 120, s.w.t)), since(s));
        } else if (c === 'pause') {
          paused = !paused;
          say(paused ? 'Time stands still. Type pause again to go on.' : 'The clock is running.');
        } else if (c === 'over' || c === 'quit') {
          if (c === 'over' && s.healed === null && a[0] !== '--give-up')
            say(amber('It is not over yet. To stop here and see the answer: over --give-up'));
          else if (c === 'quit') {
            keep(s, file);
            return end();
          } else {
            debrief(s, file);
            return end();
          }
        } else if (c === 'clear') console.clear();
        else {
          const r = s.run(line);
          if (r.out) say(r.bad ? red(r.out) : r.out);
          keep(s, file);
        }
      } catch (e) {
        say(red(e.message));
      }
      prompt();
    });
    rl.on('close', () => {
      clearInterval(timer);
      if (!s.over) {
        keep(s, file);
        say('', 'Left as it is. `wakeful resume` picks it up again.');
      }
      done();
    });
    prompt();
  });
}
export function resume() {
  const { s, saved, inc } = mine({ old: true });
  opening(inc, s);
  keep(s, saved.file);
  if (!process.stdin.isTTY) return say(since(s));
  return live(s, saved.file);
}
