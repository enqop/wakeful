// The check of a stage: for those who know it already.

import { ListChecks } from 'lucide-react';
import { useEffect, useState } from 'react';
import { type Stage, STAGES, stage } from '../kit/content';
import { checkOf } from '../kit/course';
import { ButtonLink } from '../kit/design';
import { Questions } from '../kit/questions';
import { Band, Lead, Onward, Opening, Row } from '../kit/ui';
import * as store from '../store.js';

export function CheckPage({ id }: { id: string }) {
  const s = stage(id) as Stage;
  const list = checkOf(id);
  const [score, setScore] = useState<number | null>(null);
  const of = list.length;
  const pass = score !== null && (score === of || (of > 3 && score === of - 1));
  useEffect(() => {
    store.visit(`check-${id}`);
  }, [id]);
  return (
    <>
      <Opening
        title="Do you know this?"
        crumb={
          <a className="link justify-self-start" href="#learn">
            Stage {s.n}: {s.name}
          </a>
        }
      >
        <Lead>{of} new situations. Nothing here is a trick. If you know it, you can go on without the lessons.</Lead>
      </Opening>
      <Band>
        <div className="max-w-3xl">
          <Questions
            list={list}
            done={(rights) => {
              const right = rights.filter(Boolean).length;
              setScore(right);
              store.answered(`check-${id}`, rights, right === of || (of > 3 && right === of - 1));
            }}
          />
          <div role="status">
            {score !== null && (
              <div className="enter mt-10 grid gap-4">
                <h2 className="type-heading">
                  {score} of {of}. {pass ? 'You know this.' : 'Not yet.'}
                </h2>
                <p className="text">
                  {pass
                    ? score === of
                      ? 'You can skip the lessons of this stage. The experiments are worth your time all the same.'
                      : 'Read once more why the other one was wrong, then go on. It will come back tomorrow.'
                    : 'That is what the check is for. These lessons will help most:'}
                </p>
                {!pass && (
                  <ul>
                    {s.lessons.map((l) => (
                      <li key={l.id}>
                        <a className="link inline-flex min-h-11 items-center gap-2" href={`#learn-${l.id}`}>
                          <ListChecks className="size-4" />
                          {l.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                <Row>
                  <Onward from={`check-${id}`} />
                  {pass && STAGES[s.n] && (
                    <ButtonLink variant="outline" href="#learn">
                      The path
                    </ButtonLink>
                  )}
                </Row>
              </div>
            )}
          </div>
        </div>
      </Band>
    </>
  );
}
