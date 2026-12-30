// The logbook: every prediction, quiz answer and incident, what you explained in
// your own words, and what all of it says about you. Used by the page, by the little server and by the command line.

const DAY = 86400e3;
export const fresh = () => ({ v: 1, preds: [], quiz: {}, incidents: [], said: {} });
export const isBook = (d) => d?.v === 1 && Array.isArray(d.preds) && Array.isArray(d.incidents) && !!d.quiz;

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

/** Questions come back after 1 day if wrong, and after 3, 10 and 30 days if right. */
export function review(book, id, right, now = Date.now()) {
  const step = right ? Math.min(3, (book.quiz[id]?.step ?? 0) + 1) : 0;
  book.quiz[id] = { at: now, right, step, due: now + [1, 3, 10, 30][step] * DAY };
}
export const due = (book, now = Date.now()) =>
  Object.entries(book.quiz)
    .filter(([, q]) => q.due <= now)
    .map(([id]) => id);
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
  for (const p of firsts(book)) count(p.conf, p.right);
  for (const i of book.incidents) if (i.conf) count(i.conf, i.named);
  return [...by.values()].sort((a, b) => a.conf - b.conf);
}
/** Above zero: surer than you should be. Below: too modest. Null until there is enough to say. */
export function overconfidence(cal) {
  const n = cal.reduce((s, c) => s + c.n, 0);
  return n < 5 ? null : cal.reduce((s, c) => s + (c.conf / 100) * c.n - c.right, 0) / n;
}
