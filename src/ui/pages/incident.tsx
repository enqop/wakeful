// The incident room: a page, a system in trouble, a clock, and afterwards an
// honest look at which of your moves mattered.

import { FastForward, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  amount,
  causeName,
  dark,
  damage,
  draft,
  healthy,
  judge,
  LIMIT,
  movesOf,
  named as judgedAs,
  placeName,
  play,
  whatIf,
} from '../../content/desk.js';
import { Session } from '../../content/session.js';
import { slice } from '../../engine/index.js';
import { age, clock } from '../../shell/format.js';
import { mmss } from '../draw/chart.js';
import { frame, moodOf } from '../draw/frame.js';
import { Terminal } from '../draw/terminal.js';
import { after, experiment, type Incident, stageOf, type World } from '../kit/content';
import { CAUSES, incident, PLACES } from '../kit/course';
import { ActionButton, Alert, Badge, Button, ButtonLink, Checkbox, cn, Field, Select, Textarea } from '../kit/design';
import {
  Band,
  copy,
  Lead,
  Bird,
  type Mood,
  Mount,
  Out,
  place,
  Row,
  type Running,
  Seg,
  SURE,
  useNewest,
  useThing,
  Wall,
} from '../kit/ui';
import { rich, Say, Words } from '../kit/words';
import { newLive, PartCard, useAlarms, useBoard, useLive } from '../kit/world';
import * as store from '../store.js';
import { type Chart, Next, newChart } from './experiment';

const WATCH: [string, string, string, number?][] = [
  ['good', 'Good requests', '%', 1],
  ['user.p99', 'Slowest 1%', 'ms'],
  ['rps', 'Visitors per second', ''],
  ['web.busy', 'web: workers busy', '%', 1],
  ['web.util', 'web: CPU', '%', 1],
  ['catalog.p99', 'catalog: slowest 1%', 'ms'],
  ['checkout.fail', 'checkout: failing', '%', 1],
  ['checkout.busy', 'checkout: workers busy', '%', 1],
  ['db.util', 'Database: CPU', '%', 1],
  ['db.asked', 'Database: queries asked per second', ''],
  ['db.want', 'Database: connections wanted', ''],
  ['redis.hit', 'Redis: hit rate', '%', 1],
  ['pay.arr', 'Payments: calls per second', ''],
  ['pay.fail', 'Payments: failing', '%', 1],
  ['queue.age', 'Queue: age of the oldest', 'dur'],
  ['restarts', 'Restarts, total', ''],
  ['pending', 'Pods with nowhere to run', ''],
  ['web.pods', 'web: pods', ''],
  ['catalog.pods', 'catalog: pods', ''],
];
const SPEEDS = [
  [0, 'Pause'],
  [1, '1x'],
  [4, '4x'],
] as const;
const PANES = [
  ['board', 'Board'],
  ['term', 'Terminal'],
  ['charts', 'Charts'],
  ['think', 'Think'],
] as const;

type Left = { id: string; t: number; paged: number };
type Hyp = { where: string; cause: string; conf: number; t: number };
/** What one time on call leaves behind. */
type Shift = {
  live: Running;
  paged: number;
  hyp: Hyp | null;
  hints: number;
  healed: number | null;
  watching: boolean;
  notes: [number, string][];
  typed: [number, string][];
};
/** A new page, or the one that was left open when the browser was closed. */
function take(inc: Incident, saved: unknown = null): Shift {
  const { w, acts, paged, healed, hyp, hints, notes, typed } = new Session(inc, saved as null) as World;
  const live = newLive(inc.scn, { speed: 1 });
  Object.assign(live, { w, log: acts, f: frame(w) });
  return { live, paged, hyp, hints, healed, watching: false, notes, typed } as Shift;
}
const share = (inc: Incident, s: Shift, over = false) => {
  const { hyp, hints, healed, notes, typed, paged, live } = s;
  store.share({ id: inc.id, t: live.w.t, paged, healed, over, hyp, hints, notes, typed, acts: live.log });
};

export function IncidentPage({ id }: { id: string }) {
  const inc = incident(id) as Incident;
  const [left, setLeft] = useState(
    () => (store.unfinished() as Left[]).find((s) => s.id === inc.id && s.t > s.paged) ?? null,
  );
  const [lost, setLost] = useState(false);
  const [shift, setShift] = useState(() => take(inc));
  const [part, go] = useState<'brief' | 'room' | 'closed' | 'gaveup'>('brief');
  useEffect(() => {
    store.visit(`incident-${id}`);
  }, [id]);
  // The button that was pressed is gone, so whoever uses the keyboard starts at the top of the next part.
  useEffect(() => {
    if (part !== 'brief') document.getElementById('main')?.focus({ preventScroll: true });
  }, [part]);
  if (part === 'brief')
    return (
      <Briefing
        inc={inc}
        shift={shift}
        left={left && left.t - left.paged}
        lost={lost}
        take={(on) => {
          if (on)
            try {
              setShift(take(inc, left));
            } catch {
              store.drop(inc.id);
              setLeft(null);
              return setLost(true);
            }
          go('room');
        }}
      />
    );
  if (part === 'room') return <Room inc={inc} s={shift} end={(closed) => go(closed ? 'closed' : 'gaveup')} />;
  return <Debrief inc={inc} s={shift} closed={part === 'closed'} />;
}

function Briefing({
  inc,
  shift,
  left,
  lost,
  take,
}: {
  inc: Incident;
  shift: Shift;
  left: number | null;
  lost: boolean;
  take: (on: boolean) => void;
}) {
  const [mood, setMood] = useState<Mood>('calm');
  useEffect(() => {
    const t = setTimeout(() => setMood(inc.calm ? 'watch' : 'page'), 700);
    return () => clearTimeout(t);
  }, [inc]);
  return (
    <Band tone="desk" className="brief">
      <div className="phone">
        <div className="lcd">
          <div>{clock(shift.paged)}</div>
          <b>{inc.calm ? 'Message' : 'Page'}</b>
          <p>{inc.page}</p>
        </div>
        <div className="pbtn">
          <i />
          <i />
          <i />
        </div>
      </div>
      <div className="grid gap-4">
        <Bird size={116} mood={mood} />
        <h1 className="type-title">{inc.title}</h1>
        <Lead>{inc.brief}</Lead>
        <p className="text">
          You are on call. The system on the board is live and the clock is running. Look around, write down what you
          think it is, then act.{' '}
          {inc.over
            ? 'It is over when the thing they complain about has stopped happening.'
            : 'When visitors have been fine for 45 seconds, it is over.'}
        </p>
        {left !== null && (
          <p className="text">
            You left this one open, {mmss(left)} after the page. Everything you did is still there.
          </p>
        )}
        <p role="status" className={cn('text', !lost && 'hidden')}>
          {lost && 'What was saved of this one is damaged, so you cannot go on where you were. You can start it again.'}
        </p>
        <Row>
          {left !== null && (
            <Button size="lg" onClick={() => take(true)}>
              Go on where you were
            </Button>
          )}
          <Button size="lg" variant={left === null ? 'default' : 'outline'} onClick={() => take(false)}>
            {left === null ? 'Take the page' : 'Start again'}
          </Button>
          <ButtonLink size="lg" variant="outline" href="#incidents">
            Not now
          </ButtonLink>
        </Row>
        {stageOf(inc.id)?.n === 8 && !store.beaten('nobody-can-buy') && (
          <p className="type-small">
            Your first time on call?{' '}
            <a className="link" href="#learn-incident">
              Do one together first
            </a>
            .
          </p>
        )}
        <p className="type-small text-muted-foreground">
          Level {inc.level}. About {inc.minutes} minutes. Nothing here can break anything real.
        </p>
      </div>
    </Band>
  );
}

function Room({ inc, s, end }: { inc: Incident; s: Shift; end: (closed: boolean) => void }) {
  const { live, paged } = s;
  const alarms = useAlarms();
  const [part, pick] = useState<string | null>(null);
  const [pane, show] = useState<string>('board');
  const [speed, setSpeed] = useState<number>(1);
  const [third, setThird] = useState('8');
  const [over, setOver] = useState(false);
  const { board } = useBoard({
    onpick: (k) => pick((was) => (was === k ? null : k)),
    unseen: () => !s.typed.some(([, line]) => /curl|openssl|cert|cmctl/.test(line)),
  });
  const [term] = useState(
    () =>
      new Terminal({
        world: () => live.w,
        act: (acts: Record<string, unknown>[], line: string) => live.act(acts, line),
        typed: (line: string) => {
          s.typed.push([live.w.t, line]);
          setTimeout(() => share(inc, s), 0);
        },
        hello: 'Type help for what is here. Tab completes. Everything you change is written down for the debrief.',
        chips: ['alerts', 'git log', 'kubectl get pods', 'kubectl get events', 'help'],
      }),
  );
  const charts = useThing(() => {
    const paper = ([, label, unit, max]: (typeof WATCH)[number]) =>
      newChart({ secs: 480, unit, max, label, series: [], small: true, until: 480 });
    const one = inc.metric ? ([...inc.metric] as [string, string, string]) : WATCH[0];
    const all = new Map<string, Chart>();
    return {
      one: [one[0], paper(one)] as const,
      two: ['user.p99', paper(WATCH[1])] as const,
      of: (i: string) => {
        const w = WATCH[+i];
        if (!all.has(i)) all.set(i, paper(w));
        return [w[0], all.get(i) as Chart] as const;
      },
      destroy() {
        this.one[1].destroy();
        this.two[1].destroy();
        for (const c of all.values()) c.destroy();
      },
    };
  });
  const three = charts.of(third);
  const draw = useNewest(() => {
    const from = Math.max(-60, live.w.t - 460);
    for (const [key, c] of [charts.one, charts.two, three]) {
      const data = slice(live.w, key, from, live.w.t);
      c.until = data.length;
      c.series = [{ data, ink: 'k1' }];
      c.render();
    }
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: a chart that was just chosen is still empty
  useEffect(() => {
    draw();
  }, [third]);
  const stop = useNewest(end);
  useEffect(() => {
    live.onstep = (w) => {
      if (w.t % 5 === 0) share(inc, s);
      if (w.t <= paged + 20) return;
      if (healthy(w, inc)) {
        s.healed ??= w.t as number;
        if (!s.watching && w.t - s.healed >= 5) setOver(true);
      } else {
        s.healed = null;
        s.watching = false;
        setOver(false);
      }
      if (w.t >= LIMIT) {
        live.stop();
        stop(s.healed !== null);
      }
    };
    share(inc, s);
    scrollTo(0, 0);
    return () => {
      live.onstep = null;
    };
  }, [inc, live, paged, s, stop]);
  useLive(live, (f, w) => {
    board.update(f);
    alarms.update(f);
    if (w.t % 2 === 0 || !live.timer) draw();
  });
  const { w, f } = live;
  const bad = inc.metric ? f.queue.age > 60 : f.good < 0.99;
  return (
    <Words>
      <div className="room" data-pane={pane}>
        <h1 className="sr-only">{inc.title}</h1>
        <div className="bar band">
          <Bird size={40} mood={moodOf(f) as Mood} />
          <div>
            <b className="clk">{clock(w.t)}</b>
            <span>{mmss(w.t - paged)} since the page</span>
          </div>
          <div>
            <b className="now" data-bad={bad || undefined}>
              {inc.metric ? age(f.queue.age) : f.good > 0.9995 ? '100%' : `${(f.good * 100).toFixed(1)}%`}
            </b>
            <span>{inc.metric ? 'oldest email' : 'good requests'}</span>
          </div>
          <Seg
            label="Speed of time"
            options={SPEEDS}
            value={speed}
            onPick={(v) => {
              setSpeed(v);
              live.pace(v);
            }}
          />
          <Button
            variant="outline"
            onClick={() => {
              for (let i = 0; i < 6; i++) live.step(5);
            }}
          >
            <FastForward />
            Skip 30 s
          </Button>
        </div>
        <div className="panes">
          <Seg label="What to look at" options={PANES} value={pane} onPick={show} className="w-full justify-center" />
        </div>
        <div role="status" className={over ? 'px-4 pt-4 sm:px-6' : undefined}>
          {over && (
            <Alert
              tone="success"
              title={`${inc.over || 'Visitors have been fine for 45 seconds.'} Is it really over?`}
              action={
                <Row>
                  <Button size="sm" onClick={() => end(true)}>
                    Close the incident
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      s.watching = true;
                      setOver(false);
                    }}
                  >
                    Keep watching
                  </Button>
                </Row>
              }
            />
          )}
        </div>
        <div className="roomgrid">
          <Wall className="pane p-board">
            <h2 className="sr-only">The board</h2>
            <Mount node={alarms.el} />
            <Mount node={board.root} />
            <PartCard
              part={part}
              close={() => pick(null)}
              run={(c) => {
                show('term');
                term.run(c);
              }}
            />
          </Wall>
          <div className="side">
            <div className="pane p-term">
              <h2 className="sr-only">Terminal</h2>
              <Mount node={term.root} />
            </div>
            <Think inc={inc} s={s} giveUp={() => end(false)} />
            <div className="pane p-charts">
              <h2 className="sr-only">Charts</h2>
              <Mount node={charts.one[1].root} />
              <Mount node={charts.two[1].root} />
              <div className="grid gap-1.5">
                <Select
                  size="sm"
                  aria-label="Third chart"
                  items={WATCH.map((x, i) => ({ value: String(i), label: x[1] }))}
                  value={third}
                  onValueChange={(v) => v !== null && setThird(v)}
                />
                <Mount key={third} node={three[1].root} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </Words>
  );
}

function Think({ inc, s, giveUp }: { inc: Incident; s: Shift; giveUp: () => void }) {
  const [where, setWhere] = useState<string | null>(s.hyp?.where ?? null);
  const [cause, setCause] = useState<string | null>(s.hyp?.cause ?? null);
  const [conf, setConf] = useState<number>(50);
  const [said, say] = useState('');
  const [hints, setHints] = useState(s.hints);
  const items = (xs: [string, string][]) => xs.map(([value, label]) => ({ value, label }));
  const write = () => {
    if (!where || !cause)
      return say('Pick both. A wrong guess written down is worth more than a right one you remember later.');
    const t = s.live.w.t;
    s.hyp = { where, cause, conf, t };
    s.notes.push([t, `Hypothesis: ${placeName(where)}, ${causeName(cause)} (${conf}% sure)`]);
    share(inc, s);
    say(`Written down at ${clock(t)}. Change it whenever you learn something.`);
  };
  return (
    <div className="pane p-think grid grid-cols-1 gap-4 lg:grid-cols-[8fr_4fr]">
      <form
        className="surface grid content-start gap-4 px-4 py-4"
        onSubmit={(e) => {
          e.preventDefault();
          write();
        }}
      >
        <h2 className="type-subheading">What do you think it is?</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="It starts in">
            <Select items={items(PLACES)} placeholder="Not sure yet" value={where} onValueChange={setWhere} />
          </Field>
          <Field label="It is">
            <Select items={items(CAUSES)} placeholder="Not sure yet" value={cause} onValueChange={setCause} />
          </Field>
        </div>
        <Row className="items-end justify-between">
          <div className="grid gap-1.5">
            <span className="type-label">How sure?</span>
            <Seg label="How sure are you?" options={SURE} value={conf} onPick={setConf} size="sm" />
          </div>
          <Button type="submit">Write it down</Button>
        </Row>
        <p className={cn('type-small', !said && 'sr-only')} role="status">
          {said}
        </p>
      </form>
      <div className="surface grid content-start gap-4 px-4 py-4">
        <h2 className="type-subheading">Stuck?</h2>
        <ol className={cn('bullets list-decimal!', !hints && 'sr-only')} aria-label="Hints" aria-live="polite">
          {inc.hints.slice(0, hints).map((x) => (
            <li key={x}>{rich(x)}</li>
          ))}
        </ol>
        <Row>
          <Button
            variant="outline"
            disabled={hints >= inc.hints.length}
            focusableWhenDisabled
            onClick={() => {
              s.hints++;
              s.notes.push([s.live.w.t, `Asked for hint ${s.hints}`]);
              setHints(s.hints);
            }}
          >
            {hints >= inc.hints.length ? 'No more hints' : hints ? 'Give me another hint' : 'Give me a hint'}
          </Button>
          <Button variant="ghost" onClick={giveUp}>
            Show me the answer
          </Button>
        </Row>
      </div>
    </div>
  );
}

type Move = { at: number; line: string; acts: World[] };

/** Everything that can be known once it is over. */
function lookBack(inc: Incident, s: Shift, closed: boolean) {
  const { live, paged } = s;
  const w = live.w;
  const T = w.t as number;
  const till = Math.min(LIMIT, Math.max(T, paged + 240));
  const healed = closed && s.healed !== null ? s.healed : null;
  const M = inc.metric || (['good', 'good requests', '%'] as const);
  const moves = movesOf(live.log) as unknown as Move[];
  const lost = (x: World) => damage(inc, x, paged, T) as number;
  const you = lost(w);
  const none = whatIf(inc, [], till);
  const ref = (play(inc, inc.fix as never, till) as { w: World }).w;
  const base = [
    { name: 'you', data: slice(w, M[0], 0, T), ink: 'k1' },
    { name: 'if nobody had done anything', data: slice(none, M[0], 0, till), ink: 'k2' },
    { name: 'one good answer', data: slice(ref, M[0], 0, till), ink: 'k3' },
  ];
  const verdict = judgedAs(inc, s.hyp as never) as string;
  store.finished({
    id: inc.id,
    healed: healed !== null,
    secs: healed !== null ? healed - paged : null,
    cost: you,
    nothing: lost(none),
    conf: s.hyp?.conf,
    where: s.hyp?.where,
    cause: s.hyp?.cause,
    named: verdict === 'yes',
    hints: s.hints,
  });
  share(inc, s, true);
  return {
    T,
    till,
    healed,
    M,
    moves,
    effects: moves.map((m) => judge(inc, live.log, m, you, paged, T) as [string, string]),
    lost,
    you,
    shut: dark(w, 'buy', paged, T) as number,
    nothing: lost(none),
    base,
    verdict,
    draft: draft(inc, w, { paged, healed, moves, notes: s.notes } as never) as string,
  };
}

function Debrief({ inc, s, closed }: { inc: Incident; s: Shift; closed: boolean }) {
  const [B] = useState(() => lookBack(inc, s, closed));
  const { M, moves, base, healed, you } = B;
  const { paged, hyp: H, live } = s;
  const unit = (x: number) => amount(inc, x) as string;
  const chart = useThing(() => {
    const c = newChart({
      secs: B.till,
      unit: M[2],
      max: M[2] === '%' ? 1 : undefined,
      label: `${M[1][0].toUpperCase()}${M[1].slice(1)}`,
      series: [],
    });
    c.set(base);
    c.mark(paged);
    return c;
  });
  const [off, setOff] = useState<Move[]>([]);
  const [text, setText] = useState(B.draft);
  useEffect(() => {
    scrollTo(0, 0); // in braces: newer browsers return a promise here, which React would call when the page closes
  }, []);
  const without = useMemo(() => {
    if (!off.length) return null;
    const log = live.log.filter((a) => !off.some((m) => m.acts.includes(a)));
    return whatIf(inc, log as never, B.T) as World;
  }, [off, inc, live, B]);
  useEffect(() => {
    chart.set(
      without
        ? [base[0], { name: 'without what you switched off', data: slice(without, M[0], 0, B.T), ink: 'k3' }, base[1]]
        : base,
    );
  }, [without, chart, base, M, B]);
  const next = place(after(`incident-${inc.id}`)) || { name: 'You have reached the end of the path', href: '#learn' };
  const S = stageOf(inc.id);
  const p = placeName as (x: string) => string;
  const c = causeName as (x: string) => string;
  return (
    <Words known={['incident']}>
      <Band tone="wall" className="deb">
        <div className="grid gap-4">
          <p>
            {S ? (
              <>
                <a className="link" href="#learn">
                  Stage {S.n}: {S.name}
                </a>
                , incident
              </>
            ) : (
              <a className="link" href="#incidents">
                Incidents
              </a>
            )}
          </p>
          <h1 className="type-title">{healed !== null ? `Over in ${mmss(healed - paged)}` : inc.title}</h1>
          <Lead>
            {healed === null
              ? 'It was still going when you stopped. Here is what it was.'
              : inc.metric
                ? 'The emails are going out again.'
                : `Between the page and now, visitors lost the equivalent of ${unit(you)} of complete outage. Doing nothing would have cost ${unit(B.nothing)}.`}
          </Lead>
          {!inc.metric && B.shut > 20 && (
            <p className="text">For {mmss(B.shut)} of that time, hardly anybody could buy a ticket.</p>
          )}
          <p className="text">
            {!H
              ? 'You did not write down what you thought it was. Next time, do it before the first command that changes anything. It is the only way to find out how good your instinct is.'
              : B.verdict === 'yes'
                ? `You wrote ${p(H.where)}, ${c(H.cause)}, ${mmss(H.t - paged)} after the page, ${H.conf}% sure. That is right.`
                : `You wrote ${p(H.where)}, ${c(H.cause)}, ${H.conf}% sure. ${B.verdict === 'half' ? 'Half of that is right. ' : ''}It was ${p(inc.where[0])}, ${c(inc.cause[0])}.`}
          </p>
        </div>
        <Mount node={chart.root} />
      </Band>
      <Band className="did">
        <h2 className="type-title mb-3">Which of your moves mattered?</h2>
        {moves.length ? (
          <>
            <p className="text">
              Each one was tested by replaying the whole incident without it. Switch some off to see that version of
              today.
            </p>
            <ul className="moves mt-5 border-border border-t">
              {moves.slice(0, 14).map((m, i) => (
                <li
                  key={`${m.at}${m.line}`}
                  className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-separator border-b py-3"
                >
                  <Checkbox
                    checked={!off.includes(m)}
                    onCheckedChange={(yes) => setOff(yes ? off.filter((x) => x !== m) : [...off, m])}
                    label={
                      <span className="flex flex-wrap gap-x-3">
                        <span className="tabular-nums text-muted-foreground">{clock(m.at)}</span>
                        <code>{m.line}</code>
                      </span>
                    }
                  />
                  <Badge
                    tone={({ good: 'success', bad: 'destructive' } as const)[B.effects[i][0] as 'good'] ?? 'neutral'}
                    className="h-auto whitespace-normal"
                  >
                    {B.effects[i][1]}
                  </Badge>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text">
            You changed nothing. That is a decision too, and the line for “if nobody had done anything” shows what it
            costs.
          </p>
        )}
        <p role="status" className="type-label mt-3 min-h-[1.6em]">
          {without && `Without ${off.length === 1 ? 'that' : 'those'}: ${unit(B.lost(without))}. With: ${unit(you)}.`}
        </p>
      </Band>
      <Band tone="desk">
        <div className="two [--left:7fr] [--right:5fr]">
          <div className="grid gap-4">
            <h2 className="type-title">What it was</h2>
            <Lead>
              <Say>{inc.what}</Say>
            </Lead>
            <h3 className="type-subheading">The clue</h3>
            <p className="text">
              <Say>{inc.tell}</Say>
            </p>
            <p className="type-heading border-signal border-s-4 ps-4">{inc.lesson}</p>
          </div>
          <div className="grid gap-3">
            <h3 className="type-subheading">One good answer</h3>
            <ol className="bullets list-decimal!">
              {inc.fix.map(([, x]) => (
                <li key={x}>
                  <code>{x.replace(/\{\w+:([^}]+)\}/, '<$1>')}</code>
                </li>
              ))}
            </ol>
            {!!inc.also?.length && (
              <>
                <h3 className="type-subheading mt-3">This also works</h3>
                <ul className="bullets">
                  {inc.also.map((x) => (
                    <li key={x.say}>{x.say}</li>
                  ))}
                </ul>
              </>
            )}
            <h3 className="type-subheading mt-3">Tempting, and no help</h3>
            <ul className="bullets">
              {inc.wrong.map((x) => (
                <li key={x.say}>{x.say}</li>
              ))}
            </ul>
          </div>
        </div>
      </Band>
      <Band>
        <div className="two [--left:5fr] [--right:6fr]">
          <div className="grid gap-4">
            <h2 className="type-title">So that it does not come back</h2>
            <ul className="bullets text">
              {inc.prevent.map((x) => (
                <li key={x}>
                  <Say>{x}</Say>
                </li>
              ))}
            </ul>
            <h3 className="type-subheading">The ideas behind it</h3>
            <ul className="bullets">
              {inc.next.map((x) => (
                <li key={x}>
                  <a className="link" href={`#${x}`}>
                    {experiment(x)?.title}
                  </a>
                </li>
              ))}
            </ul>
            {inc.more && (
              <p className="type-small">
                It happens to everyone: <Out href={inc.more[1]}>{inc.more[0]}</Out>
              </p>
            )}
          </div>
          <div className="grid gap-4">
            <h2 className="type-title">Write it up</h2>
            <p className="text">
              The timeline is filled in. The rest is the part that teaches. In Claude Code, <code>/postmortem</code>{' '}
              reads your draft and asks what a good reviewer would ask.
            </p>
            <Field label="Your postmortem" hideLabel>
              <Textarea
                rows={16}
                spellCheck={false}
                className="max-h-[36rem] font-mono"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </Field>
            <ActionButton
              className="justify-self-start"
              variant="outline"
              onAction={() => copy(text)}
              done="Copied"
              failed="Copying is blocked here"
            >
              Copy as Markdown
            </ActionButton>
          </div>
        </div>
      </Band>
      <Next name={next.name} href={next.href}>
        <Button
          size="lg"
          variant="outline"
          onClick={() => dispatchEvent(new Event('hashchange'))} // the same address, from the start
        >
          <RotateCcw />
          Try this one again
        </Button>
      </Next>
    </Words>
  );
}
