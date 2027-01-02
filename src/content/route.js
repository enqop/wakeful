// Finding your way on the path. It needs only the names of things, so the first page can use it
// before a single lesson has been loaded.

export function route(STAGES) {
  const LESSONS = STAGES.flatMap((s) => s.lessons);
  const lesson = (id) => LESSONS.find((l) => l.id === id);
  const stage = (id) => STAGES.find((s) => s.id === id);
  const stageOf = (id) =>
    STAGES.find((s) => s.lessons.some((l) => l.id === id) || id in s.tries || s.calls.includes(id));
  /** Which lessons an experiment builds on. */
  const needs = (id) => (stageOf(id)?.tries[id] || []).map(lesson);
  /** Everything in order: { kind, id, hash }. */
  const ROUTE = STAGES.flatMap((s) => [
    ...s.lessons.map((l) => ({ kind: 'lesson', id: l.id, hash: `learn-${l.id}`, stage: s })),
    ...(s.check.length ? [{ kind: 'check', id: s.id, hash: `check-${s.id}`, stage: s }] : []),
    ...Object.keys(s.tries).map((id) => ({ kind: 'try', id, hash: id, stage: s })),
    ...s.calls.map((id) => ({ kind: 'call', id, hash: `incident-${id}`, stage: s })),
  ]);
  const after = (hash) => ROUTE[ROUTE.findIndex((x) => x.hash === hash) + 1] || null;
  return { LESSONS, lesson, stage, stageOf, needs, ROUTE, after };
}

/** Lessons that existed before the path did. Old links still work. */
export const OLD = { aws: 'cloud', monitoring: 'metrics', sre: 'slo' };
