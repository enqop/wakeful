// The command line. Everything the browser can do that fits in letters.

import { spawn } from 'node:child_process';
import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './files.js';
import * as incident from './incident.js';
import * as learn from './learn.js';
import { options, say, bold } from './say.js';

const HELP = `${bold('OutageMedic')}, a production system you are allowed to break.

  outagemedic start                         open it in your browser. New to all this? Begin there.
  outagemedic list                          the whole path, and what you have done
  outagemedic learn [lesson]                a lesson, without its pictures

Incidents
  outagemedic page [name] [--level 1-4]     get paged, here in the terminal
  outagemedic resume                        go back to the one you left
  outagemedic look [--typed] [--json]       the board of the running incident, also one in the browser
  outagemedic ask "<command>"               look at something in it, without being able to change it
  outagemedic do "<command>"                run a command, one at a time (also: wait, call, note, hint, over)

Experiments
  outagemedic try <name>                    predict first, then see
  outagemedic show <name>                   the question, and the explanation once you have predicted
  outagemedic log [--json]                  your logbook: how often were you right when you were sure?

Free play
  outagemedic sim <name|file.json|->        run any scenario and read any number (docs/scenarios.md)
  outagemedic check <file.json>             is the incident you wrote fair?
  outagemedic lab [name]                    the same ideas with real processes on your own machine`;

/** Real processes, real sockets. Each lab is a folder or a file in labs/. */
async function lab(o) {
  const dir = join(root, 'labs');
  const labs = readdirSync(dir)
    .filter((f) => f.endsWith('.mjs') && !f.startsWith('_'))
    .map((f) => f.slice(0, -4));
  const name = o._[1];
  if (!labs.includes(name)) {
    if (name) say(`No lab called "${name}".`, '');
    return say(
      'Labs that need nothing but Node:',
      ...labs.map((x) => `  outagemedic lab ${x}`),
      '',
      'And with Docker: labs/front-door. What each one shows: labs/README.md',
    );
  }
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
// What follows these belongs to the simulated command, options and all.
const RAW = new Set(['do', 'ask', 'note']);

export async function main(argv) {
  const [verb] = argv;
  if (!verb || ['help', '--help', '-h'].includes(verb)) return say(HELP);
  if (!VERBS[verb]) throw new Error(`There is no "outagemedic ${verb}". \`outagemedic help\` shows what there is.`);
  return VERBS[verb](RAW.has(verb) ? { _: argv } : options(argv, ['json', 'steps', 'typed', 'give-up']));
}
