// What stands between the commands of one line: && and |, and the small tools behind a pipe.

import { integer, parse } from './args.js';

/** Cuts a line at an operator, but not inside quotes. Returns [text, the operator before it]. */
export function split(line, ops) {
  const out = [['', '']];
  let quote = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else {
      const op = ops.find((o) => line.startsWith(o, i));
      if (op) {
        out.push(['', op]);
        i += op.length - 1;
        continue;
      }
    }
    out.at(-1)[0] += c;
  }
  return out;
}
/** The words of a command. Quotes keep words together and disappear. */
export const wordsOf = (line) =>
  [...line.matchAll(/(?:[^\s"']|"[^"]*"|'[^']*')+/g)].map(([x]) =>
    x.replace(/"([^"]*)"|'([^']*)'/g, (_, a, b) => a ?? b),
  );

function grep(L, args) {
  const {
    pos,
    flags: f,
    rest,
  } = parse(
    args,
    {
      'invert-match': 'switch',
      'ignore-case': 'switch',
      count: 'switch',
      'only-matching': 'switch',
      'line-number': 'switch',
      'word-regexp': 'switch',
      'fixed-strings': 'switch',
      'extended-regexp': 'switch',
      color: 'switch',
      regexp: 'value',
      'after-context': 'value',
      'before-context': 'value',
      context: 'value',
      'max-count': 'value',
    },
    'grep',
    {
      v: 'invert-match',
      i: 'ignore-case',
      c: 'count',
      o: 'only-matching',
      n: 'line-number',
      w: 'word-regexp',
      F: 'fixed-strings',
      E: 'extended-regexp',
      P: 'extended-regexp',
      e: 'regexp',
      A: 'after-context',
      B: 'before-context',
      C: 'context',
      m: 'max-count',
    },
  );
  let text = f.regexp ?? [...pos, ...(rest || [])].join(' ');
  if (!text) throw new Error('grep: what should it look for? For example: | grep ERROR');
  if (f['fixed-strings']) text = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  else text = text.replace(/\\\|/g, '|');
  if (f['word-regexp']) text = `\\b(?:${text})\\b`;
  const flag = f['ignore-case'] ? 'i' : '';
  let re;
  try {
    re = new RegExp(text, flag);
  } catch {
    throw new Error('grep: invalid pattern');
  }
  let hits = L.flatMap((l, i) => (re.test(l) !== !!f['invert-match'] ? [i] : []));
  if (f['max-count'] !== undefined) hits = hits.slice(0, integer('max-count', f['max-count']));
  if (f.count) return String(hits.length);
  const no = (i, mark = ':') => (f['line-number'] ? `${i + 1}${mark}` : '');
  if (f['only-matching'])
    return f['invert-match']
      ? ''
      : hits
          .flatMap((i) => [...L[i].matchAll(new RegExp(text, `g${flag}`))].filter((m) => m[0]).map((m) => no(i) + m[0]))
          .join('\n');
  const around = (k) => Math.max(0, integer(k, f[k] ?? f.context ?? '0'));
  const [after, before] = [around('after-context'), around('before-context')];
  if (!after && !before) return hits.map((i) => no(i) + L[i]).join('\n');
  const near = new Set(hits.flatMap((i) => Array.from({ length: before + after + 1 }, (_, k) => i - before + k)));
  const out = [];
  let last = null;
  for (const i of [...near].filter((x) => x >= 0 && x < L.length).sort((a, b) => a - b)) {
    if (last !== null && i > last + 1) out.push('--');
    out.push(no(i, hits.includes(i) ? ':' : '-') + L[i]);
    last = i;
  }
  return out.join('\n');
}

/** `awk '{print $1, $3}'`, with a pattern or `NR>1` in front if you like. */
function awk(L, args) {
  const { pos, flags } = parse(args, { F: 'value' }, 'awk');
  const m = (pos[0] || '').trim().match(/^(?:\/(.*)\/|NR\s*(>|==)\s*(\d+))?\s*\{\s*print(?:\s+(.*?))?\s*;?\s*\}$/);
  if (!m) throw new Error("awk: only printing columns is simulated here, for example: | awk '{print $1, $3}'");
  const what = (m[4] || '$0').match(/"[^"]*"|\$NF|\$\d+|NR|,|\S/g);
  const odd = what.find((x) => !/^("[^"]*"|\$NF|\$\d+|NR|,)$/.test(x));
  if (odd) throw new Error(`awk: "${odd}" is not simulated here. Try: | awk '{print $1, $3}'`);
  const by = flags.F === undefined ? null : flags.F;
  let re;
  try {
    re = m[1] === undefined ? null : new RegExp(m[1]);
  } catch {
    throw new Error('awk: invalid pattern');
  }
  return L.flatMap((l, i) => {
    if (re && !re.test(l)) return [];
    if (m[2] && !(m[2] === '>' ? i + 1 > +m[3] : i + 1 === +m[3])) return [];
    const c = by === null ? l.trim().split(/\s+/) : l.split(by);
    return [
      what
        .map((x) =>
          x === ','
            ? ' '
            : x === 'NR'
              ? i + 1
              : x === '$0'
                ? l
                : x === '$NF'
                  ? c.at(-1)
                  : x[0] === '$'
                    ? (c[x.slice(1) - 1] ?? '')
                    : x.slice(1, -1),
        )
        .join(''),
    ];
  }).join('\n');
}

const some = (args, who) => {
  const short = args.map((x) => x.replace(/^-(\d+)$/, '-n$1'));
  const { pos, flags } = parse(short, { lines: 'value' }, who, { n: 'lines' });
  if (pos.length) throw new Error(`${who}: ${pos[0]}: there are no files here, only what comes through the pipe`);
  const text = flags.lines ?? '10';
  return [integer('lines', text), text[0] === '+'];
};
function sort(L, args) {
  const { flags: f } = parse(
    args,
    { numeric: 'switch', reverse: 'switch', unique: 'switch', human: 'switch', key: 'value' },
    'sort',
    { n: 'numeric', r: 'reverse', u: 'unique', h: 'human', k: 'key' },
  );
  const k = f.key === undefined ? 0 : integer('key', f.key.replace(/[,.].*$|[a-z]+$/g, ''));
  const of = (l) =>
    k
      ? (l
          .trim()
          .split(/\s+/)
          .slice(k - 1)
          .join(' ') ?? '')
      : l;
  const number = (l) => parseFloat(of(l)) || 0;
  const list = L.slice().sort((a, b) =>
    f.numeric || f.human ? number(a) - number(b) : of(a) < of(b) ? -1 : of(a) > of(b) ? 1 : 0,
  );
  if (f.reverse) list.reverse();
  return (f.unique ? [...new Set(list)] : list).join('\n');
}
function uniq(L, args) {
  const { flags: f } = parse(args, { count: 'switch', repeated: 'switch' }, 'uniq', { c: 'count', d: 'repeated' });
  const runs = [];
  for (const l of L)
    if (runs.length && runs.at(-1)[1] === l) runs.at(-1)[0]++;
    else runs.push([1, l]);
  return runs
    .filter(([n]) => !f.repeated || n > 1)
    .map(([n, l]) => (f.count ? `${String(n).padStart(7)} ${l}` : l))
    .join('\n');
}
function wc(L, args) {
  const { flags: f } = parse(args, { lines: 'switch', words: 'switch', bytes: 'switch' }, 'wc', {
    l: 'lines',
    w: 'words',
    c: 'bytes',
  });
  const lines = L.length === 1 && !L[0] ? 0 : L.length;
  const all = [
    [f.lines, lines],
    [f.words, L.join(' ').split(/\s+/).filter(Boolean).length],
    [f.bytes, lines ? L.join('\n').length + 1 : 0],
  ];
  const asked = all.filter(([on]) => on);
  return (asked.length ? asked : all).map(([, n]) => n).join(' ');
}

const TOOLS = {
  __proto__: null,
  grep,
  egrep: grep,
  awk,
  sort,
  uniq,
  wc,
  head(L, args) {
    const [n] = some(args, 'head');
    return L.slice(0, n).join('\n'); // head -n -2 leaves the last two away, as it really does
  },
  tail(L, args) {
    const [n, from] = some(args, 'tail');
    return (from ? L.slice(Math.max(0, n - 1)) : n ? L.slice(-Math.abs(n)) : []).join('\n');
  },
  less: (L) => L.join('\n'),
  more: (L) => L.join('\n'),
  cat: (L) => L.join('\n'),
};
/** One tool behind a pipe. */
export function through(text, seg) {
  const [c, ...args] = wordsOf(seg);
  if (!c) throw new Error("bash: syntax error near unexpected token `|'");
  if (!TOOLS[c])
    throw new Error(
      `${c}: not available here. Pipes: ${Object.keys(TOOLS)
        .filter((x) => !/egrep|more|less|cat/.test(x))
        .join(', ')}`,
    );
  return TOOLS[c](text === '' ? [] : text.split('\n'), args);
}
