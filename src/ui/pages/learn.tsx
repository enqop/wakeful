// The path: eleven stages, and how far you are.

import { ArrowRight, Check, ListChecks, Siren, TestTubeDiagonal } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  experiment,
  incident,
  LESSONS,
  LINKS,
  MAP,
  ROUTE,
  type Stage,
  STAGES,
  type Stop,
  stage,
  wire,
} from '../kit/content';
import { Accordion, Badge, ButtonLink, cn, Progress } from '../kit/design';
import { Questions } from '../kit/questions';
import { Review, waiting } from '../kit/review';
import { Band, Lead, Onward, Opening, place, Row } from '../kit/ui';
import { rich } from '../kit/words';
import * as store from '../store.js';

const quiz = () => store.get().quiz as Record<string, { right?: boolean } | undefined>;
const did = (x: Stop) =>
  x.kind === 'try' ? !!store.first(x.id) : x.kind === 'call' ? !!store.beaten(x.id) : !!quiz()[x.hash];
/** A stage whose check went well counts as known, even if its lessons were skipped. */
const known = (s: Stage) => quiz()[`check-${s.id}`]?.right === true;
const settled = (x: Stop) => did(x) || (known(x.stage) && (x.kind === 'lesson' || x.kind === 'check'));

/** Where to go on: the place you were at last, or the first open one. */
export function here(): Stop {
  const last = (store.get() as { here?: { hash: string } }).here?.hash;
  const at = ROUTE.find((x) => x.hash === last);
  if (at && !settled(at)) return at;
  const i = at ? ROUTE.indexOf(at) : -1;
  return ROUTE.slice(i + 1).find((x) => !settled(x)) || ROUTE.find((x) => !settled(x)) || ROUTE[0];
}
export const begun = () => !!(store.get() as { here?: unknown }).here || store.get().preds.length > 0;

/** The part of the system a stage is about, as a very small map. */
function Mini({ of: s }: { of: Stage }) {
  const seen = new Set(STAGES.slice(0, s.n).flatMap((x) => x.parts));
  const X = (c: number) => 4 + c * 26;
  const Y = (r: number) => 4 + r * 17;
  const both = (l: string[], xs: { has?: (x: string) => boolean; includes?: (x: string) => boolean }) =>
    l.slice(0, 2).every((x) => (xs.has ? xs.has(x) : xs.includes?.(x)));
  return (
    <svg viewBox="0 0 156 86" className="mini" aria-hidden="true">
      {LINKS.map((l) => {
        const [a, b] = [MAP[l[0]].at, MAP[l[1]].at];
        return (
          <path
            key={wire(l)}
            d={`M${X(a[0]) + 10} ${Y(a[1]) + 5}L${X(b[0]) + 10} ${Y(b[1]) + 5}`}
            data-s={both(l, seen) ? (both(l, s.parts) ? 'now' : 'old') : undefined}
          />
        );
      })}
      {Object.entries(MAP).map(([id, p]) => (
        <rect
          key={id}
          x={X(p.at[0])}
          y={Y(p.at[1])}
          width={20}
          height={10}
          rx={2}
          data-s={s.parts.includes(id) ? 'now' : seen.has(id) ? 'old' : undefined}
        />
      ))}
    </svg>
  );
}

const KIND = { lesson: '', check: '', try: 'Experiment', call: 'Incident' };
function Place({ of: x }: { of: Stop }) {
  const done = did(x);
  const name = x.kind === 'try' ? experiment(x.id)?.title : x.kind === 'call' ? incident(x.id)?.title : place(x)?.name;
  return (
    <li data-done={done || undefined}>
      <a
        href={`#${x.hash}`}
        className="flex min-h-12 items-center gap-3 rounded-item px-2 py-1.5 text-foreground no-underline hover:bg-accent"
      >
        <span
          className={cn(
            'grid size-6 shrink-0 place-items-center rounded-full border',
            done ? 'border-success bg-success text-card' : 'border-input text-muted-foreground',
          )}
        >
          {done ? (
            <Check className="size-4" aria-label="Done:" />
          ) : x.kind === 'try' ? (
            <TestTubeDiagonal className="size-3.5" />
          ) : x.kind === 'call' ? (
            <Siren className="size-3.5" />
          ) : null}
        </span>
        <span>
          <span className="type-label block">{name}</span>
          {KIND[x.kind] && <span className="type-caption block text-muted-foreground">{KIND[x.kind]}</span>}
        </span>
      </a>
    </li>
  );
}

function StageTitle({ of: s, now, mine }: { of: Stage; now: boolean; mine: Stop[] }) {
  const many = (k: Stop['kind'], one: string) => {
    const c = mine.filter((x) => x.kind === k).length;
    return c ? `${c} ${one}${c > 1 ? 's' : ''}` : null;
  };
  const all = mine.filter(did).length;
  return (
    <span className="grid flex-1 grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-x-4 sm:grid-cols-[3.25rem_minmax(0,1fr)_auto] sm:gap-x-6">
      <span className="stn self-start">{s.n}</span>
      <span className="grid gap-1">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="type-heading">{s.name}</span>
          {now && <Badge tone="signal">You are here</Badge>}
        </span>
        <span className="type-body font-normal">{s.line}</span>
        <span className="type-small font-normal text-muted-foreground">
          {[many('lesson', 'lesson'), many('try', 'experiment'), many('call', 'incident')].filter(Boolean).join(', ')}
          {all ? `. ${all} of ${mine.length} done` : ''}
        </span>
      </span>
      {s.parts.length > 0 && <Mini of={s} />}
    </span>
  );
}

function StageBody({ of: s, mine }: { of: Stage; mine: Stop[] }) {
  const lessons = mine.filter((x) => x.kind === 'lesson');
  const more = mine.filter((x) => x.kind === 'try' || x.kind === 'call');
  const check = mine.find((x) => x.kind === 'check');
  return (
    <div className="grid gap-6 text-foreground sm:ps-[4.75rem]">
      <div className="grid grid-cols-1 gap-x-12 gap-y-6 lg:grid-cols-2">
        {lessons.length > 0 && (
          <div>
            <h3 className="type-subheading mb-2">Lessons</h3>
            <ul>
              {lessons.map((x) => (
                <Place key={x.hash} of={x} />
              ))}
            </ul>
            {check && (
              <p className="type-small mt-3 ps-2">
                {known(s) ? (
                  'You have passed the check for this stage.'
                ) : lessons.every(did) ? (
                  <a className="link" href={`#${check.hash}`}>
                    Take the check for this stage
                  </a>
                ) : (
                  <>
                    Already know this?{' '}
                    <a className="link" href={`#${check.hash}`}>
                      Take the check
                    </a>{' '}
                    and skip the lessons.
                  </>
                )}
              </p>
            )}
          </div>
        )}
        {more.length > 0 && (
          <div>
            <h3 className="type-subheading mb-2">{lessons.length ? 'Then try it' : 'What is left'}</h3>
            <ul>
              {more.map((x) => (
                <Place key={x.hash} of={x} />
              ))}
            </ul>
            {s.page && (
              <p className="type-small mt-3 ps-2">
                <a className="link" href={`#${s.page[0]}`}>
                  {s.page[1]}
                </a>
              </p>
            )}
          </div>
        )}
      </div>
      {s.real && (
        <dl className="grid grid-cols-1 gap-x-12 gap-y-4 sm:grid-cols-2">
          {s.real.map(([a, b]) => (
            <div key={a}>
              <dt className="type-label">{a}</dt>
              <dd>{rich(b)}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="measure">
        <strong>Afterwards: </strong>
        {s.can}
      </p>
    </div>
  );
}

export function LearnPage() {
  const [cur] = useState(here);
  const some = begun();
  const n = ROUTE.filter((x) => x.kind === 'lesson' && did(x)).length;
  const [due] = useState(waiting);
  const [odd] = useState(() => (store.surprises() as string[]).map(experiment).find(Boolean));
  return (
    <>
      <Opening title={some ? 'Your path' : 'From “what is a server?” to being on call'}>
        <Lead>
          {some
            ? `The next one: ${place(cur)?.name}`
            : `${LESSONS.length} lessons in ${STAGES.length} stages. Each begins with a problem, shows you the idea in a picture you can touch, and then the real file or the real command. You need no experience.`}
        </Lead>
        {some && (
          <Progress
            className="max-w-md"
            label="Lessons done"
            value={n}
            max={LESSONS.length}
            format={(v) => `${v} of ${LESSONS.length}`}
          />
        )}
        <Row className="mt-2">
          <ButtonLink size="lg" href={place(cur)?.href ?? '#learn'}>
            {some ? 'Carry on' : 'Start with the first lesson'}
            <ArrowRight />
          </ButtonLink>
          <ButtonLink size="lg" variant="outline" href="#map">
            See how it all connects
          </ButtonLink>
          <ButtonLink size="lg" variant="outline" href="#words">
            Look up a word
          </ButtonLink>
        </Row>
      </Opening>
      {(due > 0 || odd) && (
        <Band tone="desk" id="before">
          <h2 className="type-title mb-2">Before you go on</h2>
          {due > 0 && (
            <>
              <p className="text mb-6">
                {due > 3 ? 'Three questions' : due === 1 ? 'One question' : `${due} questions`} from earlier. It takes a
                minute, and remembering is what makes it stay.
              </p>
              <Review most={3} />
            </>
          )}
          {odd && (
            <p className={cn('text', due > 0 && 'mt-8')}>
              “{odd.title}” surprised you some days ago.{' '}
              <a className="link" href={`#${odd.id}`}>
                Would you call it now?
              </a>
            </p>
          )}
        </Band>
      )}
      <Band>
        <Accordion
          as="h2"
          className="path"
          defaultValue={[cur.stage.id]}
          items={STAGES.map((s) => {
            const mine = ROUTE.filter((x) => x.stage === s);
            return {
              value: s.id,
              title: <StageTitle of={s} now={cur.stage === s} mine={mine} />,
              content: <StageBody of={s} mine={mine} />,
            };
          })}
        />
      </Band>
    </>
  );
}

export function CheckPage({ id }: { id: string }) {
  const s = stage(id) as Stage;
  const [score, setScore] = useState<number | null>(null);
  const of = s.check.length;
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
            list={s.check}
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
