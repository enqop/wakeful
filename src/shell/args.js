// Reading a command line the way the real tools do: flags may stand anywhere, and may be
// written `-n default`, `-n=default`, `-ndefault`, `--tail 5` or `--tail=5`.

/**
 * @param args the words
 * @param spec { name: 'value' | 'switch' }, with one letter or a whole word as the name
 * @param who how the command is called when it says that it does not know a flag
 * @returns { pos: words that are not flags, flags, rest: what follows `--`, or null }
 */
export function parse(args, spec, who = 'this command', alias = {}) {
  const pos = [];
  const flags = { __proto__: null };
  let rest = null;
  const known = (n) => (Object.hasOwn(spec, alias[n] ?? n) ? (alias[n] ?? n) : null);
  const odd = (f) => {
    const list = Object.keys(spec)
      .filter((k) => k.length > 1)
      .map((k) => `--${k}`);
    return new Error(
      `error: ${f} is not simulated here.${list.length ? ` ${who} knows: ${list.join(', ')}` : ` ${who} takes no flags.`}`,
    );
  };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') {
      rest = args.slice(i + 1);
      break;
    }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      const name = known(a.slice(2, eq < 0 ? undefined : eq));
      if (!name || name.length === 1) throw odd(eq < 0 ? a : a.slice(0, eq));
      if (spec[name] === 'switch') flags[name] = eq < 0 || a.slice(eq + 1) !== 'false';
      else if (eq >= 0) flags[name] = a.slice(eq + 1);
      else if (i + 1 < args.length) flags[name] = args[++i];
      else throw new Error(`error: flag needs an argument: ${a}`);
      if (typeof flags[name] === 'string') flags[name] = flags[name].replace(/^(["'])(.*)\1$/, '$2');
      continue;
    }
    if (!/^-[A-Za-z]/.test(a)) {
      pos.push(a);
      continue;
    }
    // One dash: some letters that are switches, and perhaps one with a value at the end.
    for (let k = 1; k < a.length; k++) {
      const name = known(a[k]);
      if (!name) throw odd(`-${a[k]}`);
      if (spec[name] === 'switch') {
        flags[name] = true;
        continue;
      }
      const tail = a.slice(k + 1).replace(/^=/, '');
      if (!tail && i + 1 >= args.length) throw new Error(`error: flag needs an argument: '${a[k]}' in ${a}`);
      flags[name] = (tail || args[++i]).replace(/^(["'])(.*)\1$/, '$2');
      break;
    }
  }
  return { pos, flags, rest };
}

/** "1m30s" in seconds. */
export function duration(text) {
  const m = String(text).match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!m || !m[0]) throw new Error(`error: invalid duration "${text}". For example 30s or 5m`);
  return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
}
export function integer(flag, text) {
  if (!/^[+-]?\d+$/.test(text))
    throw new Error(`error: invalid argument "${text}" for "--${flag}" flag: must be a number`);
  return parseInt(text, 10);
}

/** `app=web`, `app!=web`, `app in (web,catalog)`, `app`, and several of them with commas. */
export function selector(text) {
  const tests = (text.match(/(?:[^,(]|\([^)]*\))+/g) || []).map((x) => {
    const t = x.trim();
    const set = t.match(/^([\w./-]+)\s+(in|notin)\s+\(([^)]*)\)$/);
    if (set) {
      const of = set[3].split(',').map((v) => v.trim());
      return (l) => of.includes(l[set[1]]) === (set[2] === 'in');
    }
    const is = t.match(/^([\w./-]+)\s*(==|=|!=)\s*([\w./-]*)$/);
    if (is) return (l) => (l[is[1]] === is[3]) === (is[2] !== '!=');
    const has = t.match(/^(!?)([\w./-]+)$/);
    if (has) return (l) => has[2] in l === !has[1];
    throw new Error(`error: unable to parse requirement: ${t || '""'}. For example: -l app=web`);
  });
  if (!tests.length) throw new Error('error: the selector is empty. For example: -l app=web');
  return (labels) => tests.every((f) => f(labels));
}
/** `type=Warning`, for fields that the thing has. */
export function fields(text) {
  const tests = text.split(',').map((x) => {
    const m = x.trim().match(/^([\w.]+)\s*(==|=|!=)\s*(.*)$/);
    if (!m) throw new Error(`error: invalid field selector: "${x}". For example: type=Warning`);
    return m;
  });
  return (has) =>
    tests.every(([, k, op, v]) => {
      if (!(k in has))
        throw new Error(
          `Error from server (BadRequest): field label not supported: ${k}. Here: ${Object.keys(has).join(', ')}`,
        );
      return (String(has[k]) === v) === (op !== '!=');
    });
}
