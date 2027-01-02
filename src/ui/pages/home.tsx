import { ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { narrate } from '../../content/narrate.js';
import { mmss } from '../draw/chart.js';
import { moodOf } from '../draw/frame.js';
import { EXPERIMENTS, type Call, INCIDENTS, incident, LESSONS, PARTS, STAGES } from '../kit/content';
import { Button, ButtonLink, cn } from '../kit/design';
import { waiting } from '../kit/due';
import { Band, Lead, Bird, type Mood, Mount, Out, place, Row, setMood, useNarrow } from '../kit/ui';
import { rich, Say, Words } from '../kit/words';
import { newLive, Trips, useAlarms, useBoard, useLive } from '../kit/world';
import * as store from '../store.js';
import { begun, here } from './learn';
import { Pagers } from './lists';

// The parts of the board, and the lesson about each.
const LEARN: Record<string, string> = {
  users: 'server',
  edge: 'network',
  lb: 'copies',
  web: 'kubernetes',
  catalog: 'services',
  checkout: 'services',
  worker: 'queue',
  redis: 'cache',
  db: 'database',
  pay: 'timeouts',
  queue: 'queue',
};
const SKILLS = [
  ['/page-me', 'Runs an incident in your terminal and plays the rest of the company.'],
  ['/mentor', 'Looks at your logbook and picks what to work on.'],
  ['/explain-back', 'You teach it. It finds the hole in your explanation.'],
  ['/postmortem', 'Reviews your write-up the way a careful senior would.'],
  ['/in-my-code', 'Looks for the same failure in a repository of your own.'],
  ['/forge-incident', 'Builds a new incident with you, and proves it is fair.'],
];
const THREE = ['nobody-can-buy', 'provider-says-fixed', 'very-quiet'].map((id) =>
  INCIDENTS.find((i) => i.id === id),
) as Call[];

const Bar = ({ label, v, strong }: { label: string; v: number; strong?: boolean }) => (
  <div className={cn('bar1', strong && 'on')}>
    <span>{label}</span>
    <div>
      <i style={{ width: `${v * 2.6}%` }} />
      <b>{v}%</b>
    </div>
  </div>
);

export function HomePage() {
  const [live] = useState(() => newLive({}, { speed: 3 }));
  const alarms = useAlarms();
  const [part, pick] = useState<string | null>(null);
  const [now, say] = useState(() => narrate(live.w, live.f) as string);
  const said = useRef(0);
  const what = useRef<HTMLDivElement>(null);
  const { board, put } = useBoard({ onpick: pick, places: ['head', 'controls', 'bird'] });
  useLive(live, (f, w) => {
    board.update(f);
    alarms.update(f);
    setMood(moodOf(f) as Mood);
    if (w.t - said.current >= 2 || w.t < said.current) {
      said.current = w.t;
      say(narrate(w, f) as string);
    }
  });
  useEffect(() => () => setMood('calm'), []);
  useEffect(() => {
    if (part) what.current?.scrollIntoView({ block: 'nearest' });
  }, [part]);
  const some = begun();
  const [due] = useState(waiting);
  const next = place(here());
  const [open] = useState(() =>
    (store.unfinished() as { id: string; t: number; paged: number }[])
      .filter((s) => incident(s.id) && s.t > s.paged)
      .slice(0, 2),
  );
  const back = open.length > 0 || due > 0 || some;
  // On a phone the words belong next to the buttons, because the board is below the screen.
  const narrow = useNarrow(700);
  const telling = (
    <div className="mt-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <p className="tellnow m-0!">{now}</p>
      <Button variant="outline" onClick={live.reset}>
        Put everything right
      </Button>
    </div>
  );
  return (
    <Words>
      <Band tone="wall">
        {!narrow && <Mount node={alarms.el} />}
        <Mount node={board.root} className="bigboard" />
        {put(
          'head',
          <div className="enter-list grid gap-4 pb-2">
            <h1 className="type-display max-w-[22ch] [--size-display:clamp(2.5rem,1.5rem+2.5vw,3.5rem)]">
              Learn how real systems work, from the very beginning
            </h1>
            {back ? (
              <div className="surface grid max-w-2xl gap-3 px-5 py-4">
                <h2 className="type-subheading">Welcome back</h2>
                <ul className="grid gap-2">
                  {open.map((x) => (
                    <li key={x.id}>
                      You are in the middle of an incident:{' '}
                      <a className="link" href={`#incident-${x.id}`}>
                        {incident(x.id)?.title}
                      </a>
                      . {mmss(x.t - x.paged)} since the page, and it waits for you.
                    </li>
                  ))}
                  {due > 0 && (
                    <li>
                      <a className="link" href="#learn">
                        {due === 1 ? 'One question' : `${Math.min(3, due)} questions`} from last time
                      </a>
                      . It takes a minute.
                    </li>
                  )}
                  {some && next && !open.some((x) => next.href === `#incident-${x.id}`) && (
                    <li>
                      Next on the path:{' '}
                      <a className="link" href={next.href}>
                        {next.name}
                      </a>
                    </li>
                  )}
                </ul>
              </div>
            ) : (
              <Lead>
                Docker, Kubernetes, AWS, Terraform and the rest, explained from zero. You see each idea, change it, and
                break it.
              </Lead>
            )}
            <Row>
              <ButtonLink
                size="lg"
                href={next?.href ?? '#learn'}
                className="h-auto min-h-[calc(var(--control-height)*1.2)] shrink whitespace-normal py-2"
              >
                {some ? 'Carry on' : 'Start from the beginning'}
                <ArrowRight />
              </ButtonLink>
              <ButtonLink size="lg" variant="outline" href={some ? '#learn' : '#map'}>
                {some ? 'The whole path' : 'See how it all connects'}
              </ButtonLink>
            </Row>
            <p className="type-label mt-1">A pretend ticket shop, running live. Press a red button.</p>
          </div>,
        )}
        {put(
          'controls',
          <>
            {narrow && <Mount node={alarms.el} />}
            <Trips of={['node', 'pay', 'flush', 'surge']} live={live} className="grid-cols-2" />
            {narrow && telling}
          </>,
        )}
        {put('bird', <Bird size={150} mood={moodOf(live.f) as Mood} />)}
        <div ref={what} role="status">
          {part && (
            <div className="homecard surface enter mt-5 grid gap-2 px-5 py-4" key={part}>
              <h2 className="type-heading">{PARTS[part].name}</h2>
              <p className="text">{rich(PARTS[part].is)}</p>
              {LEARN[part] && (
                <a className="link justify-self-start" href={`#learn-${LEARN[part]}`}>
                  The lesson about this
                </a>
              )}
            </div>
          )}
        </div>
        {!narrow && telling}
      </Band>

      <Band>
        <h2 className="type-title">One path, from beginner to on call</h2>
        <p className="text mt-3">
          {LESSONS.length} lessons in {STAGES.length} stages. Each starts with a problem somebody really has, shows you
          the idea, and then hands you the real file: a Dockerfile, a Kubernetes manifest, a Terraform plan.{' '}
          {EXPERIMENTS.length} experiments and {INCIDENTS.length} incidents come where you are ready for them.
        </p>
        <ol className="short mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {STAGES.map((x) => (
            <li key={x.id}>
              <a
                href={x.lessons[0] ? `#learn-${x.lessons[0].id}` : '#learn'}
                className="stagecard surface group grid h-full grid-cols-[2.75rem_minmax(0,1fr)] content-start gap-3 p-5 text-foreground no-underline"
              >
                <span className="stn" data-here={here().stage === x || undefined}>
                  {x.n}
                </span>
                <span className="grid gap-0.5">
                  <span className="type-subheading underline-offset-4 group-hover:underline">{x.name}</span>
                  <span>{x.line}</span>
                  <span className="type-small text-muted-foreground">{x.tools}</span>
                </span>
              </a>
            </li>
          ))}
        </ol>
        <ButtonLink variant="outline" href="#learn" className="mt-6">
          Open the path
        </ButtonLink>
      </Band>

      <Band>
        <div className="two items-center [--left:7fr] [--right:5fr]">
          <div className="grid gap-4">
            <h2 className="type-title">Say what will happen. Then run it.</h2>
            <p className="text">
              <Say>
                The board above is Nightjar, a company that sells concert tickets. Four services, a database, a cache, a
                queue and three machines, with Git, Argo CD and Terraform behind them. It all runs in this page, one
                second at a time, and nothing is scripted. Fill a queue and it overflows. Add retries and they pile up.
                Break one thing and watch it reach the others.
              </Say>
            </p>
            <p className="text">
              In every experiment you commit to a prediction <strong>before</strong> anything runs. That one habit is
              what separates watching from learning.
            </p>
          </div>
          <figure className="ev">
            <figcaption className="type-label mb-3">
              Students who understood why a physics demonstration came out the way it did
            </figcaption>
            <Bar label="Never saw it" v={22} />
            <Bar label="Watched it" v={24} />
            <Bar label="Predicted, then watched" v={30} strong />
            <Bar label="Predicted, watched, discussed" v={32} strong />
            <p className="type-small mt-3 text-muted-foreground">
              <Out href="https://mazur.harvard.edu/publications/classroom-demonstrations-learning-tools-or-entertainment">
                Crouch, Fagen, Callan and Mazur, 2004
              </Out>
              . Watching alone was barely better than not being there.
            </p>
          </figure>
        </div>
      </Band>

      <Band tone="desk">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <h2 className="type-title">Your phone is about to buzz</h2>
          <ButtonLink variant="outline" href="#incidents">
            All {INCIDENTS.length} incidents
          </ButtonLink>
        </div>
        <Pagers list={THREE} />
      </Band>

      <Band tone="desk" className="pt-0">
        <div className="two [--left:5fr] [--right:6fr]">
          <div className="grid gap-4">
            <h2 className="type-title">An assistant that will not do your homework</h2>
            <p className="text">
              Open the repository in Claude Code and it becomes a colleague on the same simulated system: it can page
              you, watch what you type, question your reasoning and review your write-up. It does not give answers away,
              and a hook keeps the incident answers sealed from it while you are on call.
            </p>
            <p className="type-small text-muted-foreground">
              In a trial with almost a thousand students, those with a plain chatbot did 17% worse once it was taken
              away. With one that gave hints instead of answers, that harm was largely gone.{' '}
              <Out href="https://ideas.repec.org/a/nas/journl/v122y2025pe2422633122.html">Bastani et al., 2025</Out>.
            </p>
          </div>
          <dl className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
            {SKILLS.map(([a, b]) => (
              <div key={a}>
                <dt>
                  <code>{a}</code>
                </dt>
                <dd className="mt-1.5 text-muted-foreground">{b}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Band>
    </Words>
  );
}
