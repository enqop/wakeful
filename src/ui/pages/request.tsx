// Follow a request: one page view, hop by hop, with its addresses, its
// milliseconds and what breaks at each step.

import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { HOPS } from '../../content/hops.js';
import { run } from '../../engine/index.js';
import { ms } from '../../shell/format.js';
import { frame } from '../draw/frame.js';
import { shown } from '../draw/terminal.js';
import { experiment, type World } from '../kit/content';
import { Button, Field, Select, Switch } from '../kit/design';
import { Band, Lead, Mount, Row, useNewest } from '../kit/ui';
import { Say, Words } from '../kit/words';
import { useBoard } from '../kit/world';

type Hop = {
  id: string;
  at: string;
  tech: string;
  title: string;
  what: string;
  breaks: string;
  learn: string;
  asks: string;
  cmd: string;
  miss?: boolean;
  gate?: boolean;
  ms: (w: World) => number;
  from: (w: World) => string;
  to: (w: World) => string;
  dead?: (w: World) => string | null;
};
const at = (t: number, a: object) => ({ at: t, ...a });
const WORLDS: [string, string, object][] = [
  ['well', 'Everything is fine', {}],
  ['gate', 'NGINX stands in front of web', { setup: [{ do: 'config', door: { engine: 'nginx' } }] }],
  ['cold', 'The cache is empty', { events: [at(20, { do: 'flush' })] }],
  [
    'wall',
    'A firewall rule is missing',
    { events: [at(5, { do: 'aws', key: 'db_allow_from_nodes', val: false }), at(5, { do: 'flush' })] },
  ],
  [
    'busy',
    'Three times the visitors',
    {
      setup: [
        {
          do: 'config',
          apps: { catalog: { replicas: 9 } },
          infra: { db_instance_class: 'db.r7g.2xlarge', node_count: 4 },
        },
      ],
      events: [at(0, { do: 'surge', x: 3.1, ramp: 10 })],
    },
  ],
  ['cert', 'The certificate has expired', { setup: [{ do: 'patch', path: 'cert.expiresAt', val: 10 }] }],
];
const hopsOf = (w: World, deep: boolean) =>
  (HOPS as unknown as Hop[]).filter((x) => (!x.miss || deep) && (!x.gate || w.gw));
const world = (j: number): World => run({ setup: [], ...WORLDS[j][2] } as never, [], 60);

export function RequestPage() {
  const [j, setJ] = useState(0);
  const [w, setW] = useState<World>(() => world(0));
  const [deep, setDeep] = useState(false);
  const [want, setI] = useState(0);
  const H = hopsOf(w, deep);
  const s = H.findIndex((x) => x.dead?.(w));
  const i = Math.max(0, Math.min(want, H.length - 1, s >= 0 ? s : H.length));
  const upto = s < 0 ? H.length : s + 1;
  const { board } = useBoard({
    gauges: false,
    machines: false,
    change: false,
    onpick: (k) => {
      const n = H.findIndex((x) => x.at === k);
      if (n >= 0) setI(n);
    },
  });
  const x = H[i];
  const dead = x.dead?.(w);
  const times = H.map((h) => h.ms(w));
  const out = useMemo(() => shown(w, x.cmd) as Element, [w, x]);
  useEffect(() => {
    board.update(frame(w));
  }, [board, w]);
  useEffect(() => {
    for (const k in board.el) board.el[k].el.classList.toggle('away', k !== x.at);
  });
  const key = useNewest((e: KeyboardEvent) => {
    if ((e.target as Element).closest?.('input, select, textarea, [role=combobox], [role=listbox], [role=slider]'))
      return;
    if (e.key === 'ArrowRight') setI(Math.min(i + 1, upto - 1));
    if (e.key === 'ArrowLeft') setI(Math.max(0, i - 1));
  });
  useEffect(() => {
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [key]);
  return (
    <Words>
      <Band tone="wall" className="py-8">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
          <div className="grid gap-3">
            <h1 className="type-title">Follow a request</h1>
            <Lead>
              Somebody taps on an event. For the next few milliseconds their question travels through everything you
              will ever be paged for.
            </Lead>
          </div>
          <div className="grid gap-3">
            <Field label="Today">
              <Select
                items={WORLDS.map(([, label], n) => ({ value: String(n), label }))}
                value={String(j)}
                onValueChange={(v) => {
                  if (v === null) return;
                  setJ(+v);
                  setW(world(+v));
                  if (['cold', 'wall'].includes(WORLDS[+v][0])) setDeep(true);
                }}
              />
            </Field>
            <Switch label="This page is not in the cache" checked={deep} onCheckedChange={setDeep} />
          </div>
        </div>
        <Mount node={board.root} />
      </Band>
      <Band className="rqb">
        <p className="tot" role="status">
          <b>{ms(times.slice(0, upto).reduce((a, b) => a + b, 0))}</b>
          {s >= 0 ? `, and then it stops: ${H[s].dead?.(w)}` : ' from the tap to the page'}
        </p>
        <div className="strip" role="group" aria-label="Hops">
          {H.map((h, n) => (
            // livery-allow native-control: a piece of a time line, as wide as the time it took
            <button
              key={h.id}
              type="button"
              aria-pressed={n === i}
              data-dead={n === s || undefined}
              disabled={s >= 0 && n > s}
              style={{ flexGrow: Math.max(0.35, Math.sqrt(times[n])) }}
              onClick={() => setI(n)}
            >
              <b>{h.tech.split(/[,:]/)[0]}</b>
              <span>{ms(times[n])}</span>
            </button>
          ))}
        </div>
        <div className="hop" data-k={x.id}>
          <div className="grid gap-3">
            <p className="type-label text-muted-foreground">{x.tech}</p>
            <h2 className="type-title">{x.title}</h2>
            <p className="text">
              <Say key={x.id}>{x.what}</Say>
            </p>
            <p className="text">
              <strong>What breaks here. </strong>
              <Say key={x.id}>{x.breaks}</Say>
            </p>
            <p className="type-small">
              Try it:{' '}
              <a className="link" href={`#${x.learn}`}>
                {experiment(x.learn)?.title}
              </a>
            </p>
          </div>
          <div className="env" data-dead={dead ? '1' : undefined}>
            <div className="stamp">
              <b>{ms(times[i])}</b>
              <span>here</span>
            </div>
            <dl>
              <dt>From</dt>
              <dd>{x.from(w)}</dd>
              <dt>To</dt>
              <dd>{x.to(w)}</dd>
              <dt>Inside</dt>
              <dd>{x.asks}</dd>
            </dl>
            {dead && <p className="rts">{dead}</p>}
          </div>
          <Row className="col-span-full">
            <Button variant="outline" disabled={i === 0} onClick={() => setI(i - 1)}>
              <ArrowLeft />
              Back
            </Button>
            <Button disabled={i >= upto - 1} onClick={() => setI(i + 1)}>
              Next hop
              <ArrowRight />
            </Button>
          </Row>
        </div>
        <Mount node={out} className="outs" />
      </Band>
    </Words>
  );
}
