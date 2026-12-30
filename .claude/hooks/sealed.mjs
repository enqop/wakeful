// While an incident is running, its answer stays closed, for Claude too. Asking
// it nicely not to look would work most of the time. This works every time it
// matters: it investigates with the same commands as you, and can be as wrong.
//
// It is a seal on an envelope, not a vault. You can always read the file yourself.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const now = join(process.env.OUTAGEMEDIC_HOME || join(root, '.outagemedic'), 'incident.json');

/** Is there an incident that somebody is still working on? */
export function running() {
  if (!existsSync(now)) return false;
  try {
    const s = JSON.parse(readFileSync(now, 'utf8'));
    return !s.over && Date.now() - s.at < 2 * 3600e3;
  } catch {
    return false;
  }
}

const ANSWERS = ['src/content/incidents.js', '.outagemedic/incidents'].map((f) => join(root, f));
const inside = (dir, f) => !relative(dir, f).startsWith('..');

/** Would this tool call show the answers? */
export function shows(tool, input, cwd = root) {
  if (tool === 'Read') return ANSWERS.some((f) => inside(f, resolve(cwd, input.file_path || '')));
  if (tool === 'Grep') {
    const at = resolve(cwd, input.path || '.');
    return ANSWERS.some((f) => inside(at, f) || inside(f, at));
  }
  if (tool === 'Bash') {
    const c = input.command || '';
    if (/incidents\.js|\.outagemedic\/incidents|src\/content(?!\/(?!incidents)\w)/.test(c)) return true;
    // Searches through everything, and history with contents.
    return (
      /\bgit\s+(grep|show|diff|log\s.*(-p|--patch))\b|\brg\b|\bgrep\s+(-\w*[rR]|--recursive)/.test(c) &&
      !/bin\/outagemedic\.mjs/.test(c)
    );
  }
  return false;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let text = '';
  for await (const c of process.stdin) text += c;
  const { tool_name: tool, tool_input: input = {}, cwd } = JSON.parse(text);
  if (running() && shows(tool, input, cwd))
    console.log(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'deny',
          permissionDecisionReason:
            'An incident is running, so its answer is sealed. Look at the system instead: `node bin/outagemedic.mjs look`, `node bin/outagemedic.mjs ask "git log"`. It opens when the incident is over.',
        },
      }),
    );
}
