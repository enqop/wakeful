// The two tables of contents.

import { Check, Gauge, ListChecks, RotateCcw, Spline } from 'lucide-react';
import { type Call, experiment, INCIDENTS, needs, STAGES } from '../kit/content';
import { Badge, cn } from '../kit/design';
import { Band, Lead, Opening } from '../kit/ui';
import { here } from './learn';
import * as store from '../store.js';

const KIND = { draw: 'Draw a curve', choice: 'Pick an answer', number: 'Estimate a number' };
export const KindIcon = ({ of }: { of: keyof typeof KIND }) => {
  const Icon = { draw: Spline, choice: ListChecks, number: Gauge }[of];
  return <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />;
};

function Mark({ id }: { id: string }) {
  const f = store.first(id) as { right: boolean } | undefined;
  if (!f) return null;
  return (
    <Badge tone={f.right ? 'success' : 'neutral'} className="shrink-0">
      {f.right ? <Check /> : <RotateCcw />}
      {f.right ? 'You called it' : 'It surprised you'}
    </Badge>
  );
}

export function ExperimentsPage() {
  return (
    <>
      <Opening title="Experiments">
        <Lead>
          Each one asks what you think will happen, then runs it. Commit first, even when you are guessing. Being wrong
          here is cheap, and it is the part you will remember.
        </Lead>
        <p className="text">
          Never used Docker, Kubernetes or AWS? Begin with{' '}
          <a className="link" href="#learn">
            the lessons
          </a>
          . Each experiment says which ones it builds on.
        </p>
      </Opening>
      <Band>
        <div className="chapters grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          {STAGES.filter((s) => Object.keys(s.tries).length).map((s) => (
            <section key={s.id} className="surface p-5 sm:p-6">
              <h2 className="type-heading">{s.name}</h2>
              <p>{s.line}</p>
              <p className="type-small text-muted-foreground">{s.tools}</p>
              {s.page && (
                <p className="mt-1">
                  <a className="link" href={`#${s.page[0]}`}>
                    {s.page[1]}
                  </a>
                </p>
              )}
              <ul className="mt-3 border-separator border-t">
                {Object.keys(s.tries).map((id) => {
                  const e = experiment(id);
                  if (!e) return null;
                  return (
                    <li key={id} className="not-last:border-separator not-last:border-b">
                      <a
                        href={`#${id}`}
                        className="flex min-h-12 items-center gap-3 px-1.5 py-3 text-foreground no-underline hover:bg-accent"
                      >
                        <KindIcon of={e.type} />
                        <span className="flex-1">
                          <span className="type-label block">{e.title}</span>
                          <span className="type-caption block text-muted-foreground">
                            {KIND[e.type]}. Builds on{' '}
                            {needs(id)
                              .map((l) => l.name)
                              .join(' and ')}
                            .
                          </span>
                        </span>
                        <Mark id={id} />
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </Band>
    </>
  );
}

/** Incidents, each on the little screen it will arrive on. */
export function Pagers({ list = INCIDENTS, next }: { list?: Call[]; next?: string }) {
  return (
    <div
      className={cn(
        'pagers grid grid-cols-1 gap-4 sm:grid-cols-2',
        // As many in a row as leave no card alone in the last one.
        (list.length % 3 === 0 || list.length % 2 === 1) && 'lg:grid-cols-3',
      )}
    >
      {list.map((i) => {
        const now = i.id === next;
        const won = store.beaten(i.id) as { secs: number } | undefined;
        return (
          <a key={i.id} className="pg" data-next={now || undefined} href={`#incident-${i.id}`}>
            {now && <span className="type-label">Your next one</span>}
            <b>{i.title}</b>
            <p>{i.brief}</p>
            <span className="pgf">
              about {i.minutes} min
              {won && (
                <em>
                  <Check className="size-4" />
                  over in {Math.floor(won.secs / 60)}:{String(won.secs % 60).padStart(2, '0')}
                </em>
              )}
            </span>
          </a>
        );
      })}
    </div>
  );
}

const LEVELS = [
  ['First shifts', 'One thing broke, and the board shows where it hurts.'],
  ['Harder', 'Where it hurts is not where it starts.'],
  ['Hard', 'More than one thing looks guilty, and the obvious repair can make it worse.'],
];

export function IncidentsPage() {
  const at = here();
  const next = at.kind === 'call' && !store.beaten(at.id) ? at.id : INCIDENTS.find((i) => !store.beaten(i.id))?.id;
  return (
    <Band tone="desk" className="py-14">
      <div className="mb-9 grid gap-4">
        <h1 className="type-display">Incidents</h1>
        <Lead>
          You are on call for Nightjar. Your phone buzzes. Nothing is scripted: each one is a system with one thing
          wrong, and it reacts to whatever you do.
        </Lead>
      </div>
      <div className="grid gap-9">
        {LEVELS.map(([title, line], n) => {
          const list = INCIDENTS.filter((i) => i.level === n + 1);
          return (
            <section key={title} className="grid gap-4">
              <div>
                <h2 className="type-title">{title}</h2>
                <p className="text-muted-foreground">{line}</p>
              </div>
              <Pagers list={list} next={next} />
            </section>
          );
        })}
      </div>
    </Band>
  );
}
