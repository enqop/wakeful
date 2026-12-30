// The logbook: every prediction, quiz answer and incident. It lives in this
// browser. If Wakeful was started with `npm start`, a copy also goes to
// .wakeful/logbook.json, where Claude Code can read it.

import * as B from '../content/book.js';

const KEY = 'wakeful.v1';
const OLD = ['outagemedic.v1', 'potoo.v1']; // what it was called while it was being built
let book = B.fresh();
try {
  book = { ...B.fresh(), ...JSON.parse([KEY, ...OLD].map((k) => localStorage.getItem(k)).find(Boolean) || '{}') };
} catch {
  /* private mode: keep it in memory */
}
const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const listeners = new Set();

if (local)
  fetch('/api/logbook')
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (B.isBook(d)) {
        book = B.merge(book, d);
        save();
      }
    })
    .catch(() => {});
function save(replace = false) {
  try {
    localStorage.setItem(KEY, JSON.stringify(book));
  } catch {
    /* full or blocked */
  }
  if (local)
    fetch(`/api/logbook${replace ? '?replace' : ''}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(book),
    }).catch(() => {});
  for (const f of listeners) f(book);
}

export const get = () => book;
export const onchange = (f) => {
  listeners.add(f);
  return () => listeners.delete(f);
};
export const first = (id) => book.preds.find((p) => p.id === id);
export const beaten = (id) => book.incidents.find((x) => x.id === id && x.healed);
export const due = () => B.due(book);
export const calibration = () => B.calibration(book);

/** { id, type, conf, right, off } */
export function predicted(p) {
  book.preds.push({ ...p, at: Date.now() });
  save();
}
export function finished(i) {
  book.incidents.push({ ...i, at: Date.now() });
  save();
}
export function answered(id, right) {
  B.review(book, id, right);
  save();
}
/** What you wrote in your own words, and where you were last. */
export const said = (id) => book.said?.[id];
export function tell(id, text) {
  book.said = { ...book.said, [id]: { text, at: Date.now() } };
  save();
}
export function visit(hash) {
  if (book.here?.hash === hash) return;
  book.here = { hash, at: Date.now() };
  save();
}
export function take(json) {
  const d = JSON.parse(json);
  if (!B.isBook(d)) throw new Error('That is not an Wakeful logbook.');
  book = B.merge(book, d);
  save();
}
export function wipe() {
  book = B.fresh();
  save(true);
}

/** Where the running incident is. Someone at the command line, or Claude Code, can then look at the same one. */
export function share(s) {
  if (local)
    fetch('/api/incident', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ v: 1, by: 'browser', at: Date.now(), ...s }),
    }).catch(() => {});
}
