// The whole system with every switch exposed, and no question asked.

import { useEffect, useState } from 'react';
import { narrate } from '../../content/narrate.js';
import { slice } from '../../engine/index.js';
import { clock } from '../../shell/format.js';
import { moodOf } from '../draw/frame.js';
import { Terminal } from '../draw/terminal.js';
import { Button } from '../kit/design';
import { Band, type Mood, Mount, Seg, setMood, useNarrow, useThing } from '../kit/ui';
import { Words } from '../kit/words';
import { newLive, PartCard, TRIPS, Trips, useAlarms, useBoard, useLive } from '../kit/world';
import { newChart } from './experiment';

const SPAN = 300;
const SPEEDS = [
  [0, 'Pause'],
  [1, '1x'],
  [2, '2x'],
  [10, '10x'],
] as const;
const DOORS = [
  ['', 'AWS only'],
  ['nginx', 'NGINX'],
  ['traefik', 'Traefik'],
] as const;

export function SandboxPage() {
  const [live] = useState(() => newLive({}, { speed: 2 }));
  const alarms = useAlarms();
  const [part, pick] = useState<string | null>(null);
  const [speed, setSpeed] = useState<number>(2);
  const [door, setDoor] = useState<string>('');
  const { board, put } = useBoard({
    onpick: (k) => pick((was) => (was === k ? null : k)),
    reveal: true,
    places: ['head', 'controls'],
  });
  const [term] = useState(
    () =>
      new Terminal({
        world: () => live.w,
        act: (a: Record<string, unknown>[], l: string) => live.act(a, l),
        hello: 'Everything on the board is behind this prompt. Type help.',
        chips: ['help', 'kubectl get pods', 'git log', 'slo', 'trace buy --slow'],
      }),
  );
  const charts = useThing(() => {
    const of = [
      ['good', newChart({ secs: SPAN, unit: '%', max: 1, label: 'Good requests', small: true })],
      ['user.p99', newChart({ secs: SPAN, unit: 'ms', label: 'The slowest 1% wait', small: true })],
      ['db.asked', newChart({ secs: SPAN, unit: '', label: 'Queries sent to the database per second', small: true })],
    ] as const;
    return { of, destroy: () => of.forEach(([, c]) => c.destroy()) };
  });
  useLive(live, (f, w) => {
    board.update(f);
    alarms.update(f);
    setMood(moodOf(f) as Mood);
    const from = Math.max(-60, w.t - SPAN + 10);
    for (const [key, c] of charts.of) {
      const data = slice(w, key, from, w.t);
      c.until = data.length;
      c.series = [{ data, ink: 'k1' }];
      c.render();
    }
  });
  useEffect(() => () => setMood('calm'), []);
  const narrow = useNarrow(700);
  const trips = <Trips of={Object.keys(TRIPS)} live={live} className="mt-5 lg:grid-cols-4" />;
  return (
    <Words>
      <Band tone="wall">
        <Mount node={alarms.el} />
        <div className="sbar">
          <b className="clk">{clock(live.w.t)}</b>
          <Seg
            label="Speed of time"
            options={SPEEDS}
            value={speed}
            onPick={(v) => {
              setSpeed(v);
              live.pace(v);
            }}
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="type-label">In front of web</span>
            <Seg
              label="What stands in front of web"
              options={DOORS}
              value={door}
              onPick={(v) => {
                setDoor(v);
                live.act({ do: 'door', engine: v || null });
              }}
            />
          </div>
          <Button
            variant="outline"
            onClick={() => {
              setDoor('');
              live.reset();
            }}
          >
            Start over
          </Button>
        </div>
        <Mount node={board.root} />
        {put(
          'head',
          <>
            <h1 className="type-title">Sandbox</h1>
            <p className="tellnow">{narrate(live.w, live.f) as string}</p>
          </>,
        )}
        {put('controls', narrow && trips)}
        <PartCard part={part} close={() => pick(null)} run={(c) => term.run(c)} />
        {!narrow && trips}
      </Band>
      <Band tone="desk">
        <div className="sgrid">
          <Mount node={term.root} />
          <div className="p-charts">
            {charts.of.map(([key, c]) => (
              <Mount key={key} node={c.root} />
            ))}
          </div>
        </div>
      </Band>
    </Words>
  );
}
