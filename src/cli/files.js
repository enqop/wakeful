// What the command line keeps on disk. All of it is in .wakeful/, and all of it
// is yours: plain JSON and Markdown, on this machine only.

import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clean, fresh, merge } from '../content/book.js';
import { isSession } from '../content/session.js';
import { incident, INCIDENTS } from '../content/incidents.js';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const home = process.env.WAKEFUL_HOME || join(root, '.wakeful');
const BOOK = join(home, 'logbook.json');
const NOW = join(home, 'incident.json');

const read = (f) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'));
  } catch {
    return null;
  }
};
/** Write next to it, then swap: nobody ever reads half a file. */
export function write(f, text) {
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(`${f}.${process.pid}`, text);
  renameSync(`${f}.${process.pid}`, f);
}

let told = false;
/** A logbook that cannot be read is put aside, not written over. */
export function book() {
  const b = clean(read(BOOK));
  if (b) return b;
  if (existsSync(BOOK) && !told) {
    let n = 1;
    const at = () => `${BOOK}.broken${n > 1 ? `-${n}` : ''}`;
    while (existsSync(at())) n++;
    renameSync(BOOK, at());
    told = true;
    console.error(`Your logbook could not be read, so it was put aside: ${at()}\nA new one begins now.`);
  }
  return fresh();
}
export const keepBook = (b, replace = false) =>
  write(BOOK, JSON.stringify(replace ? clean(b) : merge(book(), clean(b)), null, 2));
export const session = () => {
  const s = read(NOW);
  return isSession(s) ? s : null;
};
export const keepSession = (s) => write(NOW, JSON.stringify(s, null, 2));
/** The browser erased everything it knew. An incident that runs in a terminal is not its business. */
export const dropSession = () => {
  if (session()?.by === 'browser') rmSync(NOW, { force: true });
};

/** A file somebody wrote by hand: say what is wrong with it. */
export function load(name) {
  let text;
  try {
    text = readFileSync(name === '-' ? 0 : resolve(name), 'utf8');
  } catch {
    throw new Error(`There is no file ${name}.`);
  }
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`${name === '-' ? 'What came in' : name} is not valid JSON: ${e.message}`);
  }
}

/** Incidents of your own live in .wakeful/incidents/, or anywhere if you give the path. */
export const own = () => {
  const d = join(home, 'incidents');
  if (!existsSync(d)) return [];
  return readdirSync(d)
    .filter((f) => f.endsWith('.json'))
    .map((f) => read(join(d, f)))
    .filter((x) => x?.id);
};
export function find(name) {
  if (/\.json$/.test(name || '')) return load(name);
  return incident(name) || own().find((x) => x.id === name) || null;
}
export const all = () => [...INCIDENTS, ...own()];
/** Where to write the next one: nightly.md, nightly-2.md and so on. With `last`, the newest that is there. */
export const postmortem = (id, last = false) => {
  const at = (n) => join(home, 'postmortems', `${id}${n > 1 ? `-${n}` : ''}.md`);
  let n = 1;
  while (existsSync(at(n))) n++;
  return at(last && n > 1 ? n - 1 : n);
};
export const postmortems = () => {
  const d = join(home, 'postmortems');
  if (!existsSync(d)) return [];
  const xs = readdirSync(d).filter((f) => f.endsWith('.md'));
  return xs.map((f) => join(d, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
};
