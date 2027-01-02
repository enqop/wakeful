// The command line. Everything the browser can do that fits in letters.

import { spawn } from 'node:child_process';
import { readdirSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './files.js';
import * as incident from './incident.js';
import * as learn from './learn.js';
import { options, say, bold, typed } from './say.js';

const HELP = `${bold('Wakeful')}, a production system you are allowed to break.

  wakeful start                         open it in your browser. New to all this? Begin there.
  wakeful list                          the whole path, and what you have done
  wakeful learn [lesson] [--answer 1,3] a lesson, without its pictures, and its questions

Incidents
  wakeful page [name] [--level 1-4]     get paged, here in the terminal
      --steps  one command at a time, without a clock      --new  drop the one that is running
  wakeful resume                        go back to the one you left
  wakeful look [--typed] [--json]       the board of the running incident, also one in the browser
  wakeful ask "<command>"               look at something in it, without being able to change it
  wakeful do "<command>"                run a command. Time moves on 5 seconds with each one
  wakeful wait 30                       let time pass
  wakeful call <where> <what> <percent> write down what you think it is. Without words it lists the choices
  wakeful note "..."                    a line for the timeline
  wakeful hint                          one of three
  wakeful over [--give-up] [--json]     close it and look back
  wakeful drafts                        the post-mortems you have started

Experiments
  wakeful try <name> [--answer 2 --sure 75]   predict first, then see
  wakeful show <name>                   the question, and the explanation once you have predicted
  wakeful log [--json]                  your logbook: how often were you right when you were sure?

Free play
  wakeful sim <name|file.json|-> [--set knob=value]… [--keys a,b] [--every 30] [--secs 600]
                                        run any scenario and read any number (docs/scenarios.md)
  wakeful check <file.json>             is the incident you wrote fair?
  wakeful lab [name]                    the same ideas with real processes on your own machine`;

/** Real processes, real sockets. Each lab is a folder or a file in labs/. */
async function lab(o) {
  const dir = join(root, 'labs');
  const labs = readdirSync(dir)
    .filter((f) => f.endsWith('.mjs') && !f.startsWith('_'))
    .map((f) => f.slice(0, -4));
  const name = o._[1];
  const docker = ['limits'];
  if (name && !labs.includes(name)) throw new Error(`No lab called "${name}". There are: ${labs.join(', ')}.`);
  if (!name)
    return say(
      'Labs that need nothing but Node:',
      ...labs.filter((x) => !docker.includes(x)).map((x) => `  wakeful lab ${x}`),
      '',
      'With Docker:',
      ...docker.map((x) => `  wakeful lab ${x}`),
      '  labs/front-door, as its README says',
      '',
      'What each one shows: labs/README.md',
    );
  const p = spawn(process.execPath, [join(dir, `${name}.mjs`), ...process.argv.slice(4)], { stdio: 'inherit' });
  await new Promise((r) =>
    p.on('exit', (c) => {
      process.exitCode = c ?? 1;
      r();
    }),
  );
}
async function start() {
  const f = join(root, 'bin', 'serve.mjs');
  if (!existsSync(f)) throw new Error('bin/serve.mjs is missing.');
  const p = spawn(process.execPath, [f], { stdio: 'inherit' });
  await new Promise((r) => p.on('exit', r));
}

const VERBS = {
  start,
  lab,
  page: incident.page,
  resume: incident.resume,
  look: incident.look,
  ask: incident.ask,
  do: incident.run,
  wait: incident.wait,
  call: incident.call,
  note: incident.note,
  hint: incident.hint,
  over: incident.over,
  drafts: incident.drafts,
  list: learn.list,
  learn: learn.teach,
  try: learn.attempt,
  show: learn.show,
  log: learn.log,
  sim: learn.sim,
  check: learn.check,
};
const JSON_ONLY = ['json'];
const KNOWN = {
  page: ['level', 'steps', 'new'],
  look: ['json', 'typed'],
  over: ['json', 'give-up'],
  list: JSON_ONLY,
  learn: ['json', 'answer'],
  show: JSON_ONLY,
  log: JSON_ONLY,
  try: ['answer', 'sure', 'set'],
  sim: ['json', 'set', 'keys', 'every', 'secs'],
};
// What follows these belongs to the simulated command, options and all.
const RAW = new Set(['do', 'ask', 'note']);

export async function main(argv) {
  const [verb] = argv;
  if (!verb || ['help', '--help', '-h'].includes(verb))
    return console.log(
      typed('wakeful list') === 'wakeful list' ? HELP : `${HELP}\n\nHere you type: ${typed('wakeful list')}`,
    );
  if (['--version', '-v', 'version'].includes(verb))
    return say(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version);
  if (!Object.hasOwn(VERBS, verb))
    throw new Error(`There is no "wakeful ${verb}". \`wakeful help\` shows what there is.`);
  return VERBS[verb](
    RAW.has(verb)
      ? { _: argv }
      : options(argv, ['json', 'steps', 'typed', 'give-up', 'new'], verb === 'lab' ? null : (KNOWN[verb] ?? [])),
  );
}
