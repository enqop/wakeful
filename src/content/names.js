// What the lists need to know about the lessons, experiments and incidents: their names, and not
// what is in them. vite.config.js puts the result into the first download, instead of the whole course.

import { EXPERIMENTS } from './experiments.js';
import { INCIDENTS } from './incidents.js';
import { STAGES } from './path.js';

const pick = (x, ...keys) => Object.fromEntries(keys.filter((k) => x[k] !== undefined).map((k) => [k, x[k]]));

export const NAMES = {
  stages: STAGES.map((s) => ({
    ...pick(s, 'id', 'n', 'name', 'line', 'tools', 'can', 'parts', 'page', 'real', 'tries', 'calls'),
    lessons: s.lessons.map((l) => pick(l, 'id', 'name', 'title')),
    check: s.check.map((c) => c.a), // only how many there are matters
  })),
  experiments: EXPERIMENTS.map((e) => ({ ...pick(e, 'id', 'title'), type: e.predict.type })),
  incidents: INCIDENTS.map((i) => pick(i, 'id', 'level', 'title', 'minutes', 'brief')),
};
