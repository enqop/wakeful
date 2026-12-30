// The logbook: every prediction, quiz answer and incident. It lives in this
// browser. If Wakeful was started with `npm start`, a copy also goes to
// .wakeful/logbook.json, where Claude Code can read it.

import * as B from '../content/book.js';

const KEY = 'wakeful.v1';
const OLD = ['outagemedic.v1', 'potoo.v1']; // what it was called while it was being built
const NOW = 'wakeful.incident';
const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};
const kept = (key) => {
  try {
    return parse(localStorage.getItem(key));
  } catch {
    return null; // storage is blocked: everything stays in memory
  }
};
let book = [KEY, ...OLD].map((k) => B.clean(kept(k))).find(Boolean) || B.fresh();
const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const listeners = new Set();
const announce = () => {
  for (const f of listeners) f(book);
};

/** Called once, the first time the browser refuses to keep the logbook. */
let trouble = null;
export const ontrouble = (f) => {
  trouble = f;
};

if (local)
  fetch('/api/logbook')
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!B.clean(d)) return;
      book = B.merge(book, B.clean(d));
      save();
    })
    .catch(() => {});
// Another tab has written to it, or erased it. That tab had everything this one had.
addEventListener('storage', (e) => {
  if (e.key !== KEY && e.key !== null) return;
  book = B.clean(parse(e.newValue)) || B.fresh();
  announce();
});
function save(replace = false) {
  if (!replace) book = B.merge(B.clean(kept(KEY)) || B.fresh(), book); // what another tab has added in the meantime
  try {
    localStorage.setItem(KEY, JSON.stringify(book));
  } catch {
    trouble?.();
    trouble = null;
  }
  if (local)
    fetch(`/api/logbook${replace ? '?replace' : ''}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(book),
    }).catch(() => {});
  announce();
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
/** One question, asked again later. */
export function reviewed(id, right, conf) {
  B.review(book, id, right, { conf });
  save();
}
/** A lesson or a check: how each of its questions went. */
export function answered(id, rights, passed) {
  B.answered(book, id, rights, passed);
  save();
}
export const surprises = () => B.surprises(book);
/** What you wrote in your own words, and where you were last. */
export const said = (id) => book.said?.[id];
export function tell(id, text, had = []) {
  const was = book.said?.[id];
  const before = was && was.text !== text ? (was.before ?? was.text) : was?.before;
  book.said = { ...book.said, [id]: { text, at: Date.now(), before, had } };
  save();
}
export function visit(hash) {
  if (book.here?.hash === hash) return;
  book.here = { hash, at: Date.now() };
  save();
}
export function take(json) {
  const d = B.clean(JSON.parse(json));
  if (!d) throw new Error('That is not a Wakeful logbook.');
  book = B.merge(book, d);
  save();
}
export function wipe() {
  book = B.fresh();
  save(true);
}

/** Where the running incident is. A page that was closed by accident, the command line and Claude Code can all look at the same one. */
export function share(s) {
  const now = JSON.stringify({ v: 1, by: 'browser', at: Date.now(), ...s });
  try {
    localStorage.setItem(NOW, now);
  } catch {
    /* then it cannot be picked up again */
  }
  if (local)
    fetch('/api/incident', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: now,
    }).catch(() => {});
}
/** The incident you were in the middle of, if there is one. */
export const unfinished = () => (B.running(kept(NOW)) ? kept(NOW) : null);
