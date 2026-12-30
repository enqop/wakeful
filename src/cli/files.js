// What the command line keeps on disk. All of it is in .outagemedic/, and all of it
// is yours: plain JSON and Markdown, on this machine only.

import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fresh, isBook, merge } from '../content/book.js';
import { isSession } from '../content/session.js';
import { incident, INCIDENTS } from '../content/incidents.js';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const home = process.env.OUTAGEMEDIC_HOME || join(root, '.outagemedic');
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

export const book = () => {
  const b = read(BOOK);
  return isBook(b) ? b : fresh();
};
export const keepBook = (b, replace = false) => write(BOOK, JSON.stringify(replace ? b : merge(book(), b), null, 2));
export const session = () => {
  const s = read(NOW);
  return isSession(s) ? s : null;
};
export const keepSession = (s) => write(NOW, JSON.stringify(s, null, 2));

/** Incidents of your own live in .outagemedic/incidents/, or anywhere if you give the path. */
export const own = () => {
  const d = join(home, 'incidents');
  if (!existsSync(d)) return [];
  return readdirSync(d)
    .filter((f) => f.endsWith('.json'))
    .map((f) => read(join(d, f)))
    .filter((x) => x?.id);
};
export function find(name) {
  if (/\.json$/.test(name || '')) {
    const x = read(resolve(name));
    if (!x) throw new Error(`${name} is not there, or it is not valid JSON.`);
    return x;
  }
  return incident(name) || own().find((x) => x.id === name) || null;
}
export const all = () => [...INCIDENTS, ...own()];
export const postmortem = (id) => join(home, 'postmortems', `${id}.md`);
export const postmortems = () => {
  const d = join(home, 'postmortems');
  if (!existsSync(d)) return [];
  const xs = readdirSync(d).filter((f) => f.endsWith('.md'));
  return xs.map((f) => join(d, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
};
