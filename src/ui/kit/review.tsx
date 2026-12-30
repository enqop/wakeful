// Questions that come back, a few days after you answered them.

import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import * as store from '../store.js';
import { question } from './content';
import { Button } from './design';
import { Answers, Row, Seg, SURE } from './ui';
import { rich } from './words';

type Asked = NonNullable<ReturnType<typeof question>>;
const all = (): [string, Asked][] =>
  (store.due() as string[]).flatMap((id): [string, Asked][] => {
    const q = question(id, (store.get().quiz as Record<string, { step: number }>)[id].step);
    return q ? [[id, q]] : [];
  });
/** How many questions are waiting. */
export const waiting = () => all().length;

/** One after the other. First you say how sure you are of the answer in your head, then the answers appear. */
export function Review({ most = 99 }: { most?: number }) {
  const [list] = useState(() => all().slice(0, most));
  const [i, go] = useState(0);
  const [sure, setSure] = useState<number | null>(null);
  const [picked, pick] = useState<number | null>(null);
  const [right, count] = useState(0);
  if (!list[i])
    return (
      <p className="text" role="status">
        <strong>Done. </strong>
        {right} of {list.length} from memory. {right < list.length ? 'The others come back tomorrow.' : ''}
      </p>
    );
  const [id, q] = list[i];
  const over = picked !== null;
  return (
    <div className="grid max-w-3xl content-start gap-4">
      <p className="type-small text-muted-foreground">
        {i + 1} of {list.length}, from{' '}
        <a className="link" href={`#${q.hash}`}>
          {q.title}
        </a>
      </p>
      <p className="type-lead">{rich(q.q)}</p>
      {!over && (
        <div className="grid gap-2">
          <span className="type-label">
            {sure === null ? 'Answer it in your head first. How sure are you?' : 'How sure are you?'}
          </span>
          <Seg label="How sure are you?" options={SURE} value={sure} onPick={setSure} />
        </div>
      )}
      {sure !== null && (
        <Answers
          label={q.q}
          options={q.options}
          picked={picked}
          right={over ? q.answer : undefined}
          onPick={(k) => {
            pick(k);
            if (k === q.answer) count(right + 1);
            store.reviewed(id, k === q.answer, sure);
          }}
        />
      )}
      <div role="status" className="grid gap-2">
        {over && (
          <p className="text">
            {picked !== q.answer && sure === 95 && <strong>You were certain about this one. </strong>}
            {rich(q.why(picked))}
          </p>
        )}
      </div>
      {over && (
        <Row>
          <Button
            onClick={() => {
              go(i + 1);
              setSure(null);
              pick(null);
            }}
          >
            {list[i + 1] ? 'The next one' : 'Done'}
            <ArrowRight />
          </Button>
        </Row>
      )}
    </div>
  );
}
