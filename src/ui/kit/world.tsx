// A running system on a page: the board, the buttons that break it, and the card
// behind each part.

import { X } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { annunciator, Board as Drawing } from '../draw/board.js';
import { Live } from '../draw/live.js';
import { PARTS, type World } from './content';
import { Button, cn, IconButton } from './design';
import { type Running, useNewest, useThing } from './ui';
import { Say } from './words';

export type BoardDrawing = {
  root: Element;
  el: Record<string, { el: Element }>;
  update: (f: unknown) => void;
  destroy: () => void;
};
export const newBoard = (o: Record<string, unknown>) => new Drawing(o as object) as unknown as BoardDrawing;
export const newLive = (scn: object, o: object) => new Live(scn, o as object) as unknown as Running;

/** The big board, with places on it for a title, buttons and the bird. */
export function useBoard(o: Record<string, unknown> & { onpick?: (k: string) => void; places?: string[] }) {
  const onpick = useNewest((k: string) => o.onpick?.(k));
  const { board, at } = useThing(() => {
    const at = Object.fromEntries((o.places || []).map((p) => [p, document.createElement('div')]));
    const board = newBoard({ ...o, ...at, onpick: o.onpick ? onpick : undefined });
    return { board, at, destroy: () => board.destroy() };
  });
  return { board, put: (place: string, children: ReactNode) => createPortal(children, at[place]) };
}
export function useAlarms() {
  const [alarms] = useState(() => annunciator() as { el: Element; update: (f: unknown) => void });
  return alarms;
}

/** Runs a world while the page is open, and draws again with every frame of it. */
export function useLive(live: Running, onframe: (f: Running['f'], w: World) => void) {
  const [, again] = useState(0);
  const draw = useNewest(onframe);
  useEffect(() => {
    let n = 0;
    live.onframe = (f, w) => {
      draw(f, w);
      again(++n);
    };
    draw(live.f, live.w);
    live.play();
    return () => {
      live.stop();
      live.onframe = null;
    };
  }, [live, draw]);
}

type Switch = {
  name: string;
  sub: string;
  act: (w: World) => Record<string, unknown>;
  on?: (w: World) => boolean;
  gate?: boolean;
};
const ill = (w: World) => w.pods.some((p: World) => p.ill === 'fail');
export const TRIPS: Record<string, Switch> = {
  node: { name: 'Kill a machine', sub: 'it loses power', act: (w) => ({ do: 'killNode', i: 0, n: w.t }) },
  pay: {
    name: 'Slow the payments',
    sub: '8 seconds per card',
    act: (w) => ({ do: 'pay', slow: w.pay.slow > 1 ? 1 : 45 }),
    on: (w) => w.pay.slow > 1,
  },
  flush: { name: 'Empty the cache', sub: 'redis-cli flushall', act: () => ({ do: 'flush' }) },
  surge: {
    name: 'Sell a big show',
    sub: '4 times the visitors',
    act: (w) =>
      w.users.surges.length ? { do: 'patch', path: 'users.surges', val: [] } : { do: 'surge', x: 4, ramp: 25 },
    on: (w) => w.users.surges.length > 0,
  },
  wall: {
    name: 'Close the firewall',
    sub: 'to the database',
    act: (w) => ({ do: 'aws', key: 'db_allow_from_nodes', val: !w.aws.db_allow_from_nodes }),
    on: (w) => !w.aws.db_allow_from_nodes,
  },
  lock: {
    name: 'Take a lock',
    sub: 'and go to lunch',
    act: (w) =>
      w.db.lock
        ? { do: 'killQuery', which: 'holder' }
        : { do: 'lock', blocks: ['catalog', 'checkout'], table: 'events' },
    on: (w) => !!w.db.lock,
  },
  bad: {
    name: 'Ship a bad release',
    sub: 'forty queries per page',
    act: (w) => ({
      do: 'merge',
      author: 'dana',
      msg: 'catalog 4.3.0: show seat availability',
      apps: { catalog: { image: w.git.work.apps.catalog.image === '4.3.0' ? '4.2.0' : '4.3.0' } },
    }),
    on: (w) => w.live.catalog.image === '4.3.0',
  },
  poison: { name: 'Break three emails', sub: 'they crash the worker', act: () => ({ do: 'poison', n: 3 }) },
  // These need a gateway in front of web.
  sick: {
    name: 'Make one pod fail fast',
    sub: 'a 500 in a millisecond',
    act: (w) => (ill(w) ? { do: 'well' } : { do: 'ill', kind: 'fail', i: 1 }),
    on: ill,
    gate: true,
  },
  crash: {
    name: 'Crash one web pod',
    sub: 'its process, not its machine',
    act: () => ({ do: 'ill', kind: 'down', i: 2 }),
    gate: true,
  },
  least: {
    name: 'Prefer the least busy pod',
    sub: 'instead of taking turns',
    act: (w) => ({ do: 'door', ...w.gw.spec, lb: w.gw.spec.lb === 'least' ? 'turn' : 'least' }),
    on: (w) => w.gw?.spec.lb === 'least',
    gate: true,
  },
  typo: {
    name: 'Send 10% to a typo',
    sub: 'web-nxt instead of web-next',
    act: (w) => ({ do: 'door', ...w.gw.spec, next: 'web-nxt', weight: w.gw.spec.weight ? 0 : 10 }),
    on: (w) => w.gw?.spec.weight > 0,
    gate: true,
  },
};

/** Things that hurt the system look like switchgear: a mushroom button in a square housing. */
export function Trips({ of, live, className }: { of: string[]; live: Running; className?: string }) {
  const w = live.w;
  return (
    <div className={cn('trips', className)}>
      {of.map((k) => {
        const { name, sub, act, on, gate } = TRIPS[k];
        if (gate && !w.gw) return null;
        const alone = k === 'node' && w.nodes.filter((n: World) => n.deadAt === null).length < 2;
        return (
          // livery-allow native-control: a big red button, drawn as one
          <button
            key={k}
            type="button"
            className="trip"
            data-t={k}
            aria-pressed={on ? on(w) : undefined}
            disabled={alone}
            onClick={() => live.act(act(live.w))}
          >
            <i />
            <b>{name}</b>
            <span>{sub}</span>
          </button>
        );
      })}
    </div>
  );
}

/** The card behind a part of the board. */
export function PartCard({ part, close, run }: { part: string | null; close: () => void; run: (cmd: string) => void }) {
  const box = useRef<HTMLElement>(null);
  const from = useRef<HTMLElement | null>(null);
  const p = part ? PARTS[part] : null;
  // Focus goes into the card, and back to the part it came from.
  useEffect(() => {
    if (!part) return;
    from.current = document.activeElement as HTMLElement | null;
    box.current?.querySelector('h3')?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: 'nearest' });
  }, [part]);
  const leave = () => {
    close();
    from.current?.focus();
  };
  if (!p) return null;
  return (
    <aside
      ref={box}
      aria-label={p.name}
      className="partcard surface enter mt-4 grid gap-3 px-5 py-4"
      key={part}
      onKeyDown={(e) => {
        if (e.key === 'Escape') leave();
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="type-heading outline-none" tabIndex={-1}>
          {p.name}
        </h3>
        <IconButton label="Close" icon={<X />} onClick={leave} tooltip={false} />
      </div>
      <p className="text">
        <Say>{p.is}</Say>
      </p>
      <p className="text">
        <strong>Leans on. </strong>
        <Say>{p.leans}</Say>
      </p>
      <div>
        <h4 className="type-label mb-1.5">How it fails</h4>
        <ul className="bullets">
          {p.fails.map((f) => (
            <li key={f}>
              <Say>{f}</Say>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap gap-2">
        {p.look.map((c) => (
          <Button
            key={c}
            size="sm"
            variant="secondary"
            className="h-auto min-h-8 whitespace-normal py-1.5 text-start font-mono"
            onClick={() => run(c)}
          >
            {c}
          </Button>
        ))}
      </div>
    </aside>
  );
}
