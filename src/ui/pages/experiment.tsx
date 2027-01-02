// One experiment: a question, your prediction, the run, and what it means.

import { ArrowRight, FastForward, Play, RotateCcw, Spline } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { accepted, close as near, CURVE_RULE, judged, perform, tidy, truthOf } from '../../content/lab.js';
import { Chart as Paper, mmss, say as units } from '../draw/chart.js';
import { frame } from '../draw/frame.js';
import { shown } from '../draw/terminal.js';
import { experiment, knobsOf } from '../kit/course';
import { after, type Experiment, needs, type Stage, stageOf, type World } from '../kit/content';
import { Accordion, ActionButton, Button, ButtonLink, cn, Slider } from '../kit/design';
import { Questions } from '../kit/questions';
import { Answers, Band, calm, copy, Lead, Mount, Out, place, Row, Seg, SURE, useNewest, useThing } from '../kit/ui';
import { rich, Say, Words } from '../kit/words';
import { newBoard } from '../kit/world';
import * as store from '../store.js';

export type Chart = {
  root: Element;
  o: Record<string, unknown>;
  y0: number;
  y1: number;
  until: number;
  series: unknown[];
  set: (series: unknown[]) => void;
  show: (t: number) => void;
  mark: (t: number | null) => void;
  render: () => void;
  freeze: () => void;
  bend: (vals: number[]) => void;
  predicted: () => number[];
  destroy: () => void;
};
export const newChart = (o: Record<string, unknown>) => new Paper(o as never) as unknown as Chart;

type Run = World;
type Verdict = { head: string; sub?: string; text: string; lucky?: string };
const isPct = (unit: string) => (unit[0] === '%' ? unit : ` ${unit}`);

/** Everything that is drawn: the board, the paper and the film between them. */
function useLab(e: Experiment, onsec: (k: number) => void, ondraw: () => void) {
  const p = e.predict;
  const sec = useNewest(onsec);
  const drew = useNewest(ondraw);
  return useThing(() => {
    const board = newBoard({
      focus: e.focus,
      gauges: false,
      machines: true,
      reveal: true,
      change: e.focus.some((f) => ['git', 'argo'].includes(f)),
    });
    const first: unknown[] = [];
    perform({ ...e, secs: 1 }, {}, false, ((w: World) => first.push(frame(w))) as never);
    board.update(first[0]);
    // The quiet part before anything happens, so the paper is not empty.
    const before: number[] = p.type === 'draw' ? (perform(e, {}, false) as Run).span(p.key, 0, p.known) : [];
    let film: unknown[] = [];
    const seek = (t: number, mark: boolean) => {
      if (!film.length) return;
      const k = Math.max(0, Math.min(e.secs - 1, Math.round(t)));
      board.update(film[k]);
      sec(k);
      if (mark) {
        chart.mark(k);
        under?.mark(k);
      }
    };
    const drawing = p.type === 'draw';
    const chart = newChart({
      secs: e.secs,
      unit: drawing ? p.unit : e.chart.unit,
      max: drawing ? undefined : e.chart.max,
      min: e.chart.min,
      label: drawing ? p.label : e.chart.label || e.chart.keys[0][1],
      marks: e.chart.marks,
      series: drawing ? [{ data: before, ink: 'k1' }] : [],
      until: drawing ? p.known : 0,
      draw: drawing ? { known: p.known, max: p.max, onchange: drew } : null,
      onscrub: (t: number) => seek(t, false),
    });
    const under = e.under
      ? newChart({
          secs: e.secs,
          unit: e.under.unit,
          max: e.under.max,
          min: e.under.min,
          label: e.under.label || (e.under.keys.length === 1 ? e.under.keys[0][1] : ''),
          series: [],
          small: true,
          onscrub: (t: number) => seek(t, false),
        })
      : null;
    const lines = (r: Run, changed = false) =>
      e.chart.keys.map(([key, name], i) => ({
        name: !changed ? name : e.chart.keys.length === 1 ? 'with your change' : `${name}, with your change`,
        data: r.span(key, 0, e.secs),
        ink: `k${i + 1}`,
      }));
    const others = (r: Run) =>
      (e.versus || []).map((v, i) => ({
        name: v.label,
        data: r.vs[i].span(v.key || e.chart.keys[0][0], 0, e.secs),
        ink: `k${i + 2}`,
      }));
    const lower = (r: Run) =>
      under?.set(
        (e.under?.keys || []).map(([key, name], i) => ({
          name: (e.under?.keys.length ?? 0) > 1 ? name : '',
          data: r.span(key, 0, e.secs),
          ink: `k${i + 1}`,
        })),
      );
    const run = (knobs: Record<string, unknown>, versus: boolean): Run => {
      film = [];
      return perform(e, knobs, versus, ((w: World) => film.push(frame(w))) as never);
    };
    return {
      board,
      chart,
      under,
      before,
      seek,
      lines,
      others,
      lower,
      run,
      destroy() {
        board.destroy();
        chart.destroy();
        under?.destroy();
      },
    };
  });
}

/** Sliders for those who cannot draw, or would rather not. */
function Points({ e, start, bend }: { e: Experiment; start: number; bend: (v: number[]) => void }) {
  const n = 5;
  const [vals, set] = useState<number[]>(() => Array(n).fill(start));
  const p = e.predict;
  const show = (units as unknown as Record<string, (v: number) => string>)[p.unit] ?? String;
  return (
    <div className="sl grid gap-3">
      {vals.map((v, i) => (
        <Slider
          key={i}
          label={
            <>
              <span className="sr-only">{p.label} at </span>
              {mmss(p.known + ((e.secs - p.known) * (i + 1)) / n)}
            </>
          }
          min={0}
          max={p.max}
          step={p.max / 200}
          value={v}
          format={show}
          onValueChange={(x) => {
            const next = vals.map((y, j) => (j === i ? x : y));
            set(next);
            bend(next);
          }}
        />
      ))}
    </div>
  );
}

export function ExperimentPage({ id }: { id: string }) {
  const e = experiment(id) as Experiment;
  const p = e.predict;
  const S = stageOf(id) as Stage;
  const base1 = needs(id);
  const [v, setV] = useState<number | null>(null);
  const [conf, setConf] = useState<number | null>(null);
  const [phase, setPhase] = useState<'ask' | 'run' | 'told'>('ask');
  const [playing, setPlaying] = useState(false);
  const [sec, setSec] = useState(0);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [res, setRes] = useState<Run>(null);
  const [turned, setTurned] = useState('');
  const lab = useLab(e, setSec, () => setV(1));
  const base = useRef<Run>(null);
  const raf = useRef(0);
  const verdictBox = useRef<HTMLDivElement>(null);
  const papers = useRef<HTMLDivElement>(null);
  const deck = useRef<HTMLDivElement>(null);
  // The button that started it is gone now. What it started is here.
  useEffect(() => {
    if (phase !== 'run') return;
    deck.current?.focus({ preventScroll: true });
    // On a phone the chart has moved to the top by now.
    if (innerWidth < 976)
      papers.current?.firstElementChild?.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
  }, [phase]);
  // On a small screen the chart goes to the top, so that what follows is right below it.
  const showChart = () => {};
  useEffect(() => {
    store.visit(id);
    return () => cancelAnimationFrame(raf.current);
  }, [id]);
  useEffect(() => {
    if (!verdict) return;
    verdictBox.current?.focus({ preventScroll: true });
    showChart();
  }, [verdict]);

  const { chart, under } = lab;
  const both = (f: (c: Chart) => void) => [chart, under].forEach((c) => c && f(c));

  function finish() {
    cancelAnimationFrame(raf.current);
    setPlaying(false);
    both((c) => c.show(e.secs));
    if (phase !== 'told') chart.set([...lab.lines(base.current), ...lab.others(base.current)]);
    lab.seek(e.secs - 1, false);
    if (phase !== 'told') tell();
  }
  const end = useNewest(finish);
  function play() {
    cancelAnimationFrame(raf.current);
    both((c) => c.mark(null));
    if (calm()) {
      setTimeout(end, 0);
      return;
    }
    setPlaying(true);
    const secs = Math.max(4.5, Math.min(9, e.secs / 45));
    let t0: number | null = null;
    const next = (now: number) => {
      t0 ??= now;
      const t = ((now - t0) / 1000 / secs) * e.secs;
      if (t >= e.secs) return end();
      both((c) => c.show(t));
      lab.seek(t, false);
      raf.current = requestAnimationFrame(next);
    };
    raf.current = requestAnimationFrame(next);
  }
  function start() {
    if (missing) return;
    setPhase('run');

    const r = lab.run({}, true);
    base.current = r;
    setRes(r);
    Object.assign(chart.o, {
      unit: e.chart.unit,
      max: p.type === 'draw' ? Math.max(p.max, e.chart.max || 0) : e.chart.max,
      label: e.chart.label || e.chart.keys[0][1],
    });
    if (p.type === 'draw') chart.freeze();
    chart.series = lab.lines(r);
    lab.lower(r);
    play();
    if (innerWidth < 976)
      papers.current?.firstElementChild?.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
  }
  function tell() {
    const r = base.current;
    const truth = truthOf(e, r) as number;
    const mine = v ?? 0;
    const sure = conf ?? 50;
    let right: boolean;
    let head: string;
    let sub: string | undefined;
    let off: number | undefined;
    if (p.type === 'choice') {
      right = mine === truth;
      head = right ? 'You called it.' : 'Not this time.';
    } else if (p.type === 'number') {
      right = near(e, mine, truth) as boolean;
      head = right ? 'Close.' : mine < truth ? 'More than that.' : 'Less than that.';
      const u = isPct(p.unit);
      const n = (x: number) => x.toLocaleString('en');
      const [lo, hi] = accepted(e, truth);
      sub = `You said ${n(mine)}${u}. It was ${n(tidy(e, truth))}${u}. ${right ? 'That counts' : 'That does not count'}: ${lo === hi ? 'only the exact number is' : `anything from ${n(lo)} to ${n(hi)} is`} accepted.`;
    } else {
      const j = judged(e as never, r, chart.predicted()) as { right: boolean; word: string; err: number };
      right = j.right;
      head = `${j.word}.`;
      sub = `On average your line was ${Math.round(j.err * 100)}% of the paper’s height away from what happened. ${right ? 'That counts.' : 'That does not count.'} ${CURVE_RULE}`;
      off = j.err;
    }
    store.predicted({
      id,
      type: p.type,
      conf: sure,
      right,
      off,
      said: p.type === 'choice' ? p.options[mine] : p.type === 'number' ? mine : undefined,
      first: !store.first(id),
    });
    setVerdict({
      head,
      sub,
      text: e.tell(r),
      lucky:
        !right && sure >= 95
          ? 'You were certain. Those are the ones worth remembering.'
          : right && sure <= 25
            ? 'You called it a guess, but you knew more than you thought.'
            : undefined,
    });
    setPhase('told');
  }
  function twist(changed: Record<string, unknown>) {
    cancelAnimationFrame(raf.current);
    setPlaying(false);
    const same = Object.entries(changed).every(([k, x]) => x === knobsOf(e)[k]);
    const r = lab.run(same ? {} : changed, same);
    if (same) {
      base.current = r;
      chart.set([...lab.lines(r), ...lab.others(r)]);
    } else {
      chart.set([
        ...lab.lines(r, true),
        {
          name: e.chart.keys.length === 1 ? 'as it was' : `${e.chart.keys[0][1]}, as it was`,
          data: base.current.span(e.chart.keys[0][0], 0, e.secs),
          ink: 'was',
        },
      ]);
    }
    setTurned(same ? 'Back to how it was.' : compare(e, r, base.current));
    setRes(r);
    lab.lower(r);
    chart.show(e.secs);
    lab.seek(e.secs - 1, false);
  }

  const lo = p.log ? Math.log(p.min) : p.min;
  const hi = p.log ? Math.log(p.max) : p.max;
  const [est, setEst] = useState(() =>
    p.type === 'number' ? Math.round((((p.log ? Math.log(p.start) : p.start) - lo) / (hi - lo)) * 1000) : 0,
  );
  const estimate = (x: number): number => {
    const y = lo + ((hi - lo) * x) / 1000;
    return tidy(e, p.log ? Math.exp(y) : y);
  };
  const missing =
    v === null
      ? {
          draw: 'Draw your curve or set the sliders first.',
          number: 'Move the slider to your estimate.',
          choice: 'Pick an answer first.',
        }[p.type]
      : conf === null
        ? 'Now say how sure you are.'
        : '';
  return (
    <Words>
      <Band tone="wall" className="lab" data-phase={phase}>
        <div className="labg pt-2 pb-8" data-first={phase === 'ask' && p.type !== 'draw' ? 'pick' : undefined}>
          <div className="ask grid gap-4">
            <p>
              <a className="link" href="#learn">
                Stage {S.n}: {S.name}
              </a>
              , experiment
            </p>
            <h1 className="type-title">{e.title}</h1>
            <Lead className="font-medium">
              <Say>{e.ask}</Say>
            </Lead>
            <p className="text text-muted-foreground">
              <Say>{e.scene}</Say>
            </p>
            {base1.length > 0 && (
              <p className="type-small">
                Builds on{' '}
                {base1.map((l, i) => (
                  <span key={l.id}>
                    {i > 0 && ' and '}
                    <a className="link" href={`#learn-${l.id}`}>
                      {l.name}
                    </a>
                  </span>
                ))}
                .
              </p>
            )}
          </div>
          <div className="pick grid gap-4">
            {verdict && (
              <div ref={verdictBox} tabIndex={-1} className="verdict enter grid gap-3">
                {turned && <p className="type-label text-muted-foreground">Your first run</p>}
                <h2 className="type-title">{verdict.head}</h2>
                {verdict.sub && <p className="text">{verdict.sub}</p>}
                <p className="text">
                  <Say>{verdict.text}</Say>
                </p>
                {verdict.lucky && <p className="text text-muted-foreground">{verdict.lucky}</p>}
              </div>
            )}
            {(phase !== 'told' || p.type === 'choice') && (
              <div
                className={cn('predict grid gap-4', phase === 'run' && 'pointer-events-none opacity-60')}
                inert={phase === 'run'}
              >
                {p.type === 'choice' && (
                  <Answers
                    label="Your prediction"
                    options={p.options}
                    picked={v}
                    open
                    onPick={setV}
                    right={phase === 'told' ? (truthOf(e, base.current) as number) : undefined}
                    word="What happened"
                  />
                )}
                {p.type === 'number' && (
                  <div className="surface px-5 pt-4 pb-5">
                    <p className="mb-3" aria-hidden>
                      <span className="type-figure">{v === null ? '?' : v.toLocaleString('en')}</span>
                      {isPct(p.unit)}
                    </p>
                    <Slider
                      className="[&_output]:hidden"
                      label="Your estimate"
                      min={0}
                      max={1000}
                      value={est}
                      format={(x) => `${estimate(x).toLocaleString('en')}${isPct(p.unit)}`}
                      onValueChange={(x) => {
                        setEst(x);
                        setV(estimate(x));
                      }}
                    />
                    <p className="type-caption mt-1 flex justify-between text-muted-foreground">
                      <span>{p.min}</span>
                      <span>{p.max}</span>
                    </p>
                  </div>
                )}
                {p.type === 'draw' && (
                  <>
                    <p className="type-label flex items-center gap-2.5">
                      <Spline className="size-6 shrink-0" />
                      Draw on the chart, from the line to the right edge, or open the sliders.
                    </p>
                    <Accordion
                      className="keys"
                      items={[
                        {
                          title: 'Use sliders instead of drawing',
                          content: <Points e={e} start={lab.before.at(-1) ?? 0} bend={(x) => chart.bend(x)} />,
                        },
                      ]}
                    />
                  </>
                )}
                {phase !== 'told' && (
                  <>
                    <div className="grid gap-2">
                      <span className="type-label">How sure are you?</span>
                      <Seg label="How sure are you?" options={SURE} value={conf} onPick={setConf} />
                    </div>
                    <Row>
                      <Button
                        size="lg"
                        className="run"
                        disabled={!!missing}
                        focusableWhenDisabled
                        aria-describedby={`${id}-missing`}
                        onClick={start}
                      >
                        <Play />
                        Run the experiment
                      </Button>
                      <span id={`${id}-missing`} className="type-small text-muted-foreground">
                        {missing}
                      </span>
                    </Row>
                  </>
                )}
              </div>
            )}
          </div>
          <div ref={papers} className="papers">
            <Mount node={chart.root} className="paper1" />
            {under && <Mount node={under.root} />}
            {phase !== 'ask' && (
              <div
                ref={deck}
                role="group"
                aria-label="This run"
                tabIndex={-1}
                className="deck flex flex-wrap items-end gap-x-5 gap-y-3"
              >
                <Slider
                  className="min-w-52 flex-1"
                  label="Time in this run"
                  min={0}
                  max={e.secs - 1}
                  value={sec}
                  format={mmss}
                  onValueChange={(t) => lab.seek(t, true)}
                />
                {playing ? (
                  <Button variant="outline" className="skip" onClick={finish}>
                    <FastForward />
                    Skip to the end
                  </Button>
                ) : (
                  <Button variant="outline" onClick={play}>
                    <RotateCcw />
                    Play it again
                  </Button>
                )}
              </div>
            )}
            {phase === 'told' && e.knobs && <Knobs e={e} twist={twist} said={turned} />}
          </div>
        </div>
        <p role="status" className="sr-only">
          {phase === 'run' ? 'It is running. The result comes in a few seconds.' : ''}
        </p>
        <Mount node={lab.board.root} />
      </Band>
      {phase === 'told' && res && <After e={e} res={res} />}
    </Words>
  );
}

/** The numbers of a changed run next to those of the first one. */
function compare(e: Experiment, now: Run, was: Run) {
  const show = (units as unknown as Record<string, (v: number) => string>)[e.chart.unit] ?? String;
  const of = (r: Run) => {
    const v: number[] = r.span(e.chart.keys[0][0], 0, e.secs);
    const [lo, hi, end] = [Math.min(...v), Math.max(...v), v[v.length - 1]].map(show);
    return lo === hi ? `${lo} all the time` : `between ${lo} and ${hi}, and ${end} at the end`;
  };
  const [a, b] = [of(now), of(was)];
  return a === b ? `No difference: ${a}, as in your first run.` : `With your change: ${a}. In your first run: ${b}.`;
}

function Knobs({ e, twist, said }: { e: Experiment; twist: (k: Record<string, unknown>) => void; said: string }) {
  const [cur, set] = useState(() => ({ ...knobsOf(e) }));
  return (
    <div className="knobs surface grid gap-4 px-5 py-4">
      <h2 className="type-subheading">Turn a knob, and it runs again</h2>
      <div className="flex flex-wrap gap-x-7 gap-y-4">
        {Object.entries(e.knobs || {}).map(([k, x]) => (
          <div key={k} className="grid gap-1.5">
            <span className="type-label">{x.label}</span>
            <Seg
              label={x.label}
              options={x.of.map((o) => [o, x.say(o)] as const)}
              value={cur[k]}
              onPick={(o) => {
                const next = { ...cur, [k]: o };
                set(next);
                twist(next);
              }}
            />
          </div>
        ))}
      </div>
      <p className="text min-h-[1.5em]" role="status">
        {said}
      </p>
    </div>
  );
}

function After({ e, res }: { e: Experiment; res: Run }) {
  const [cmd, setCmd] = useState(e.real[0][0]);
  const nxt = place(after(e.id)) || { name: 'The whole path', href: '#learn' };
  // A knob makes another run, and then the terminal shows that one.
  const out = useMemo(() => shown(res.w, cmd) as Element, [res, cmd]);
  const claude = `/explain-back ${e.id}`;
  return (
    <div className="after">
      <Band>
        <div className="two [--left:6fr] [--right:5fr]">
          <div className="grid gap-4">
            <h2 className="type-title">Why</h2>
            {e.why.map((t) => (
              <p key={t} className="text">
                <Say>{t}</Say>
              </p>
            ))}
            {e.more && (
              <p className="type-small">
                Read more: <Out href={e.more[1]}>{e.more[0]}</Out>
              </p>
            )}
          </div>
          <div className="quiz grid gap-4">
            <h2 className="type-heading">Same idea, new situation</h2>
            <Questions list={[e.quiz]} done={([right]) => store.reviewed(e.id, right)} />
          </div>
        </div>
      </Band>
      <Band tone="desk">
        <div className="two [--left:5fr] [--right:7fr]">
          <div className="grid gap-4">
            <h2 className="type-title">See it in the terminal</h2>
            <p className="text">
              These run against the last second of the run above. They are the commands you would use on a real system.
            </p>
            <ul className="reals grid gap-4">
              {e.real.map(([c, n]) => (
                <li key={c} className="grid gap-1.5">
                  <Button
                    variant={c === cmd ? 'default' : 'outline'}
                    aria-pressed={c === cmd}
                    className="h-auto min-h-(--control-height) w-full justify-start whitespace-normal py-2 text-start font-mono"
                    onClick={() => setCmd(c)}
                  >
                    {c}
                  </Button>
                  <span className="type-small text-muted-foreground">{rich(n)}</span>
                </li>
              ))}
            </ul>
          </div>
          <Mount node={out} className="outs" />
        </div>
      </Band>
      <Next name={nxt.name} href={nxt.href}>
        <ButtonLink variant="outline" href="#experiments">
          All experiments
        </ButtonLink>
        <div className="type-small flex basis-full flex-wrap items-center gap-3 pt-2 text-muted-foreground">
          <span>
            Think you can explain it? In Claude Code, <code>{claude}</code> asks you questions until you can.
          </span>
          <ActionButton
            size="sm"
            variant="ghost"
            onAction={() => copy(claude)}
            done="Copied"
            failed="Copying is blocked here"
          >
            Copy the command
          </ActionButton>
        </div>
      </Next>
    </div>
  );
}

/** What comes next on the path. */
export function Next({ name, href, children }: { name: string; href: string; children: React.ReactNode }) {
  return (
    <Band className="onward">
      <p className="text-muted-foreground">Next on the path</p>
      <h2 className="type-title mt-1 mb-5">{name}</h2>
      <Row>
        <ButtonLink size="lg" href={href}>
          Go on
          <ArrowRight />
        </ButtonLink>
        {children}
      </Row>
    </Band>
  );
}
