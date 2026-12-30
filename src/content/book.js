// The logbook: every prediction, quiz answer and incident, what you explained in
// your own words, and what all of it says about you. Used by the page, by the little server and by the command line.

const DAY = 86400e3;
export const fresh = () => ({ v: 1, preds: [], quiz: {}, incidents: [], said: {} });
export const isBook = (d) => d?.v === 1 && Array.isArray(d.preds) && Array.isArray(d.incidents) && !!d.quiz;

/** A logbook as it was found, without the entries that are damaged. Null if it is not a logbook at all. */
export function clean(d) {
  if (!isBook(d)) return null;
  const has = (x, k, type) => typeof x?.[k] === type && (type !== 'number' || Number.isFinite(x[k]));
  const entries = (xs, ok) =>
    Object.fromEntries(Object.entries(xs || {}).filter(([, x]) => has(x, 'at', 'number') && ok(x)));
  return {
    v: 1,
    preds: d.preds.filter((x) => has(x, 'id', 'string') && has(x, 'at', 'number') && has(x, 'conf', 'number')),
    quiz: entries(d.quiz, () => true),
    incidents: d.incidents.filter(
      (x) => has(x, 'id', 'string') && has(x, 'at', 'number') && (!x.healed || has(x, 'secs', 'number')),
    ),
    said: entries(d.said, (x) => has(x, 'text', 'string')),
    here: has(d.here, 'hash', 'string') && has(d.here, 'at', 'number') ? d.here : undefined,
  };
}

/** Two logbooks into one. Nothing is lost, and nothing is counted twice. */
export function merge(a, b) {
  const uniq = (xs) => [...new Map(xs.map((x) => [`${x.id}/${x.at}`, x])).values()].sort((x, y) => x.at - y.at);
  const newer = (x = {}, y = {}) => {
    const out = { ...x };
    for (const k in y) if (y[k] && (!out[k] || out[k].at < y[k].at)) out[k] = y[k];
    return out;
  };
  return {
    v: 1,
    preds: uniq([...a.preds, ...b.preds]),
    quiz: newer(a.quiz, b.quiz),
    incidents: uniq([...a.incidents, ...b.incidents]),
    said: newer(a.said, b.said),
    here: newer({ x: a.here }, { x: b.here }).x,
  };
}

/**
 * Questions come back after 1 day if wrong, and after 3, 10 and 30 days if right.
 * Answering one again before it is due is practice: it does not move on.
 */
export function review(book, id, right, { now = Date.now(), conf } = {}) {
  const was = book.quiz[id];
  const early = right && was?.right && now < was.due;
  const step = early ? was.step : right ? Math.min(3, (was?.step ?? 0) + 1) : 0;
  book.quiz[id] = { at: now, right, step, due: early ? was.due : now + [1, 3, 10, 30][step] * DAY };
  if (conf) book.quiz[id].conf = conf;
}
/**
 * A lesson or a stage check was answered: `rights` says how each question went.
 * The missed ones come back tomorrow. If there were none, one of them comes back anyway.
 */
export function answered(book, key, rights, passed = rights.every(Boolean), now = Date.now()) {
  book.quiz[key] = { at: now, right: passed };
  const missed = rights.flatMap((ok, i) => (ok ? [] : [i]));
  for (const i of missed.length ? missed : [key.length % rights.length])
    review(book, `${key}/${i}`, rights[i], { now });
}
/** What is due, the longest waiting first, and two from the same place not after each other if it can be helped. */
export function due(book, now = Date.now()) {
  const left = Object.entries(book.quiz)
    .filter(([, q]) => q.due <= now)
    .sort((a, b) => a[1].due - b[1].due)
    .map(([id]) => id);
  const from = (id) => id?.split('/')[0];
  const out = [];
  while (left.length) {
    const i = left.findIndex((id) => from(id) !== from(out.at(-1)));
    out.push(...left.splice(Math.max(0, i), 1));
  }
  return out;
}
/** Experiments that surprised you at least three days ago, and that you have not called right since. */
export const surprises = (book, now = Date.now()) => {
  const last = new Map(book.preds.map((p) => [p.id, p]));
  return [...last.values()].filter((p) => p.right === false && now - p.at > 3 * DAY).map((p) => p.id);
};
/** The first try is the one that counts. Later ones are practice. */
export const firsts = (book) => {
  const m = new Map();
  for (const p of book.preds) if (!m.has(p.id)) m.set(p.id, p);
  return [...m.values()];
};

/** For each level of confidence: how often were you right? */
export function calibration(book) {
  const by = new Map();
  const count = (conf, right) => {
    const x = by.get(conf) || { conf, n: 0, right: 0 };
    x.n++;
    x.right += right ? 1 : 0;
    by.set(conf, x);
  };
  // A curve described in words was never marked, so it says nothing here.
  for (const p of firsts(book)) if (p.right !== null) count(p.conf, p.right);
  for (const i of book.incidents) if (i.conf) count(i.conf, i.named);
  for (const q of Object.values(book.quiz)) if (q.conf) count(q.conf, q.right);
  return [...by.values()].sort((a, b) => a.conf - b.conf);
}
/** Above zero: surer than you should be. Below: too modest. Null until there is enough to say. */
export function overconfidence(cal) {
  const n = cal.reduce((s, c) => s + c.n, 0);
  return n < 5 ? null : cal.reduce((s, c) => s + (c.conf / 100) * c.n - c.right, 0) / n;
}

// The incident you are in, as src/content/session.js saves it.
export const isSession = (s) =>
  s?.v === 1 && typeof s.id === 'string' && Number.isFinite(s.t) && Array.isArray(s.acts) && Array.isArray(s.typed);
/** Is anybody still in it? An incident nobody has touched for two hours is not running any more. */
export const running = (s, now = Date.now()) => isSession(s) && !s.over && now - s.at < 2 * 3600e3;
