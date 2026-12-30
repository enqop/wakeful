import { useState } from 'react';
import type { Question } from './content';
import { Answers } from './ui';
import { rich } from './words';

/** Questions one below the other. `done` is told how each of them went, once all are answered. */
export function Questions({ list, done }: { list: Question[]; done: (rights: boolean[]) => void }) {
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
                if (Object.keys(next).length === list.length) done(list.map((q, j) => next[j] === q.a));
              }}
            />
            <div role="status" className="grid gap-2">
              {k !== undefined && <p>{rich(c.of[k][1])}</p>}
              {k !== undefined && k !== c.a && (
                <p>{rich(c.of[c.a][1].replace(/^Yes[.:,] (.)/, (_, x) => x.toUpperCase()))}</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
