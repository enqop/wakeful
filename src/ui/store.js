// The logbook: every prediction, quiz answer and incident. It lives in this
// browser. If Potoo was started with `npm start`, a copy also goes to
// .potoo/logbook.json, where Claude Code can read it.

const KEY = 'potoo.v1';
const fresh = () => ({ v: 1, preds: [], quiz: {}, incidents: [] });
const DAY = 86400e3;

let book = fresh();
try { book = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* private mode: keep it in memory */ }
const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const listeners = new Set();

if (local) {
  fetch('/api/logbook').then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.v === 1) { book = merge(book, d); save(); } }).catch(() => {});
}
function merge(a, b) {
  const uniq = (xs) => [...new Map(xs.map((x) => [`${x.id}/${x.at}`, x])).values()].sort((x, y) => x.at - y.at);
  const quiz = { ...a.quiz }; for (const k in b.quiz) if (!quiz[k] || quiz[k].at < b.quiz[k].at) quiz[k] = b.quiz[k];
  return { v: 1, preds: uniq([...a.preds, ...b.preds]), quiz, incidents: uniq([...a.incidents, ...b.incidents]) };
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(book)); } catch { /* full or blocked */ }
  if (local) fetch('/api/logbook', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(book) }).catch(() => {});
  for (const f of listeners) f(book);
}

export const get = () => book;
export const onchange = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const first = (id) => book.preds.find((p) => p.id === id);
export const beaten = (id) => book.incidents.find((x) => x.id === id && x.healed);

/** { id, type, conf, right, off } The first try counts; later ones are practice. */
export function predicted(p) { book.preds.push({ ...p, at: Date.now() }); save(); }
export function finished(i) { book.incidents.push({ ...i, at: Date.now() }); save(); }

/** Questions come back after 1 day if wrong, and after 3, 10 and 30 days if right. */
export function answered(id, right) {
  const step = right ? Math.min(3, (book.quiz[id]?.step ?? 0) + 1) : 0;
  book.quiz[id] = { at: Date.now(), right, step, due: Date.now() + [1, 3, 10, 30][step] * DAY }; save();
}
export const due = (now = Date.now()) => Object.entries(book.quiz).filter(([, q]) => q.due <= now).map(([id]) => id);

export function take(json) { const d = JSON.parse(json); if (d?.v !== 1 || !Array.isArray(d.preds)) throw new Error('That is not a Potoo logbook.'); book = merge(book, d); save(); }
export function wipe() { book = fresh(); save(); }

/** For each level of confidence: how often were you right? */
export function calibration(b = book) {
  const seen = new Set(); const by = new Map();
  for (const p of b.preds) { if (seen.has(p.id)) continue; seen.add(p.id); const x = by.get(p.conf) || { conf: p.conf, n: 0, right: 0 }; x.n++; x.right += p.right ? 1 : 0; by.set(p.conf, x); }
  for (const i of b.incidents) if (i.conf) { const x = by.get(i.conf) || { conf: i.conf, n: 0, right: 0 }; x.n++; x.right += i.named ? 1 : 0; by.set(i.conf, x); }
  return [...by.values()].sort((a, b2) => a.conf - b2.conf);
}
