// Printing for people. Colour only where it can be seen, words wrapped to the window.

import { basename } from 'node:path';

const on = process.stdout.isTTY && !process.env.NO_COLOR;
const ink = (n) => (s) => (on ? `\x1b[${n}m${s}\x1b[0m` : String(s));
export const bold = ink(1);
export const dim = ink(2);
export const red = ink(31);
export const green = ink(32);
export const amber = ink(33);

export const width = () => Math.min(92, process.stdout.columns || 92);
export function wrap(text, pad = '') {
  return text
    .split('\n')
    .map((l) => {
      const out = [];
      let line = '';
      for (const word of l.split(' ')) {
        if ((pad + line + word).length > width() && line) {
          out.push(line.trimEnd());
          line = '';
        }
        line += `${word} `;
      }
      return [...out, line.trimEnd()].map((x) => pad + x).join('\n');
    })
    .join('\n');
}
/** The lessons use **bold** and `code`. Wrapped first, because colour codes have a length. */
export const words = (text, pad) =>
  wrap(text, pad)
    .replace(/\*\*([^*]+)\*\*/g, (_, x) => bold(x))
    .replace(/`([^`]+)`/g, (_, x) => (on ? bold(x) : `\`${x}\``));
/** The texts say “wakeful do”. Most people have not installed it, so they get the command they can really type. */
const called = basename(process.argv[1] || '') === 'wakeful' ? 'wakeful' : 'node bin/wakeful.mjs';
export const typed = (text) => String(text).replace(/(?<![\w/@.])wakeful (?=[a-z<])/g, `${called} `);
export const say = (...xs) => console.log(typed(xs.join('\n')));
export const json = (x) => console.log(JSON.stringify(x, null, 2));

/** What was typed after `do`, as one line again. The shell took the quotes away; words with spaces need them back. */
export const line = (args) =>
  args.length < 2
    ? (args[0] ?? '')
    : args.map((x) => (x === '' || /[\s|&;]/.test(x) ? (x.includes('"') ? `'${x}'` : `"${x}"`) : x)).join(' ');

/** ['do', 'x', '--every', '30', '--json'] -> { _: ['do', 'x'], every: '30', json: true }. `--set` can come more than once. */
export function options(argv, flags = [], known = null) {
  const o = { _: [] };
  const put = (k, v) => {
    o[k] = k === 'set' && o.set !== undefined ? [].concat(o.set, v) : v;
  };
  for (let i = 0; i < argv.length; i++) {
    const m = /^--([a-z-]+)(?:=(.*))?$/s.exec(argv[i]);
    if (!m) o._.push(argv[i]);
    else if (m[2] !== undefined) put(m[1], m[2]);
    else if (flags.includes(m[1]) || i + 1 >= argv.length) put(m[1], true);
    else put(m[1], argv[++i]);
  }
  const odd = known && Object.keys(o).find((k) => k !== '_' && !known.includes(k));
  if (odd)
    throw new Error(
      `There is no option --${odd} here.${known.length ? ` You can use: ${known.map((k) => `--${k}`).join(', ')}.` : ''}`,
    );
  return o;
}
