import { useState } from 'react';
import type { Question } from './content';
import { Answers } from './ui';
import { rich } from './words';

/** Questions one below the other. `done` is called with the number of right ones when all are answered. */
export function Questions({ list, done }: { list: Question[]; done: (right: number) => void }) {
  const [said, say] = useState<Record<number, number>>({});
  return (
    <ol className="asks grid gap-9">
      {list.map((c, i) => {
        const k = said[i];
        return (
          <li key={c.q} className="grid gap-3">
            <p className="type-lead">{rich(c.q)}</p>
            <Answers
              label={c.q}
              options={c.of.map((x) => x[0])}
              picked={k ?? null}
              right={k === undefined ? undefined : c.a}
              onPick={(n) => {
                const next = { ...said, [i]: n };
                say(next);
                if (Object.keys(next).length === list.length) done(list.filter((q, j) => next[j] === q.a).length);
              }}
            />
            <div role="status" className="grid gap-2">
              {k !== undefined && <p>{rich(c.of[k][1])}</p>}
              {k !== undefined && k !== c.a && <p>{rich(c.of[c.a][1].replace(/^Yes[.:,] /, ''))}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
