// Printing for people. Colour only where it can be seen, words wrapped to the window.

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
export const say = (...xs) => console.log(xs.join('\n'));
export const json = (x) => console.log(JSON.stringify(x, null, 2));

/** ['do', 'x', '--every', '30', '--json'] -> { _: ['do', 'x'], every: '30', json: true } */
export function options(argv, flags = []) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const m = /^--([a-z-]+)(?:=(.*))?$/s.exec(argv[i]);
    if (!m) o._.push(argv[i]);
    else if (m[2] !== undefined) o[m[1]] = m[2];
    else if (flags.includes(m[1]) || i + 1 >= argv.length) o[m[1]] = true;
    else o[m[1]] = argv[++i];
  }
  return o;
}
