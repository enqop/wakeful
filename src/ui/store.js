// The logbook: every prediction, quiz answer and incident. It lives in this
// browser. If Wakeful was started with `npm start`, a copy also goes to
// .wakeful/logbook.json, where Claude Code can read it.

import * as B from '../content/book.js';

const KEY = 'wakeful.v1';
const OLD = ['outagemedic.v1', 'potoo.v1']; // what it was called while it was being built
const NOW = 'wakeful.incident'; // the one on the page right now
const OPEN = 'wakeful.incidents'; // every one that was left open, by name
const DRAFTS = 'wakeful.drafts';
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
const keep = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* then it is gone when the page is */
  }
};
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
  edition++;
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

/** Another number each time the logbook was replaced as a whole, so that a list made from it is made again. */
let edition = 0;
export const turn = () => edition;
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
  edition++;
  save();
}
/** Everything goes: the logbook, what was half written, and the incidents that were left open. */
export function wipe() {
  book = B.fresh();
  edition++;
  for (const k of [NOW, OPEN, DRAFTS, ...OLD])
    try {
      localStorage.removeItem(k);
    } catch {
      /* storage is blocked, so nothing was there */
    }
  if (local) fetch('/api/incident', { method: 'DELETE' }).catch(() => {});
  save(true);
}

/** What you were writing in your own words, before you kept it. */
export const draft = (id) => {
  const all = kept(DRAFTS);
  return typeof all?.[id] === 'string' ? all[id] : null;
};
export function jot(id, text) {
  const { [id]: _, ...rest } = kept(DRAFTS) || {};
  keep(DRAFTS, text === null ? rest : { ...rest, [id]: text });
}

/** Every incident that was left open, by name. An older version kept only the last one. */
function opened() {
  const all = kept(OPEN) || {};
  const last = kept(NOW);
  if (B.isSession(last) && !(last.at <= all[last.id]?.at)) all[last.id] = last;
  return Object.fromEntries(Object.entries(all).filter(([, s]) => B.isSession(s) && !s.over));
}
/** Where the running incident is. A page that was closed by accident, the command line and Claude Code can all look at the same one. */
export function share(s) {
  const now = { v: 1, by: 'browser', at: Date.now(), ...s };
  const { [s.id]: _, ...others } = opened();
  keep(OPEN, s.over ? others : { ...others, [s.id]: now });
  keep(NOW, now);
  if (local)
    fetch('/api/incident', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(now),
    }).catch(() => {});
}
/** The incidents you were in the middle of, the last one first. They wait as long as you like. */
export const unfinished = () => Object.values(opened()).sort((a, b) => b.at - a.at);
/** One of them cannot be read any more. */
export function drop(id) {
  const { [id]: _, ...others } = opened();
  keep(OPEN, others);
  if (kept(NOW)?.id === id) keep(NOW, null);
}
