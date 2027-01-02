// How many questions are waiting, and where they are asked. The questions themselves are only
// loaded when there are any.

import { lazy, Suspense } from 'react';
import * as store from '../store.js';
import { experiment, lesson, stage } from './content';

const Asked = lazy(() => import('./review'));
const exists = (key: string) => {
  const [, kind, id] = key.match(/^(learn|check)-([^/]+)/) ?? [];
  return !!(kind === 'learn' ? lesson(id) : kind ? stage(id)?.check.length : experiment(key));
};
export const waiting = () => (store.due() as string[]).filter(exists).length;

export const Review = (props: { most?: number }) => (
  <Suspense fallback={<div className="min-h-60" />}>
    <Asked {...props} />
  </Suspense>
);
