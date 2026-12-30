// The front door: how NGINX, Traefik and Gateway API differ and fit together.
// Five things to play with, in the order in which the questions come up.

import { ArrowRight, Siren } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { DIALECTS } from '../../content/dialects.js';
import { ACCIDENTS as accidents, CHAPTER, INTENTS, OBEYS, RULES, specFor, TRY, WHICH } from '../../content/door.js';
import { parseRule, resolve } from '../../engine/index.js';
import { type Experiment, experiment, incident } from '../kit/content';
import {
  Badge,
  Button,
  Checkbox,
  CodeBlock,
  cn,
  Field,
  Input,
  Select,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsList,
  TabsTrigger,
} from '../kit/design';
import { FrontDoorPicture } from '../kit/flow';
import { Band, Lead, Row, Seg } from '../kit/ui';
import { rich } from '../kit/words';
import { KindIcon } from './lists';

type Side = 'nginx' | 'traefik' | 'same';
const NAME: Record<Side, string> = { nginx: 'NGINX', traefik: 'Traefik', same: 'The same' };

type Want = keyof typeof INTENTS;
type Dialect = {
  name: string;
  kind: string;
  line: string;
  render: (spec: object) => { lines: [string, string?][]; notes: Record<string, string> };
};
const LANGUAGES = DIALECTS as unknown as Record<string, Dialect>;

/** One intention, two dialects side by side. */
function Dialects() {
  const [on, set] = useState<Want[]>(['split']);
  const [left, setLeft] = useState('gateway');
  const [right, setRight] = useState('nginx');
  const last = on.at(-1);
  const pane = (k: string, pick: (k: string) => void, label: string) => {
    const d = LANGUAGES[k];
    const r = d.render(specFor(on as never, k === 'traefik' ? 'traefik' : 'nginx'));
    const notes = Object.entries(r.notes).filter(([n]) => on.includes(n as Want));
    return (
      <div className="grid content-start gap-4">
        <Seg
          label={label}
          options={Object.entries(LANGUAGES).map(([id, v]) => [id, v.name] as const)}
          value={k}
          onPick={pick}
        />
        <p className="type-small lg:min-h-[3em]">
          <strong>
            {d.kind[0].toUpperCase()}
            {d.kind.slice(1)}.{' '}
          </strong>
          {d.line}
        </p>
        <CodeBlock
          title={d.name}
          code={r.lines.map(([t]) => t).join('\n')}
          highlight={r.lines.flatMap(([, z], i) => (z && on.includes(z as Want) ? [i + 1] : []))}
        />
        <ul className="grid gap-3">
          {notes.map(([n, t]) => (
            <li key={n} className={cn('border-s-4 ps-3', n === last ? 'border-signal' : 'border-separator')}>
              {rich(t)}
            </li>
          ))}
        </ul>
      </div>
    );
  };
  return (
    <div className="grid gap-7">
      <div className="wants grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
        {(Object.keys(INTENTS) as Want[]).map((k) => (
          <Switch
            key={k}
            label={INTENTS[k].say}
            checked={on.includes(k)}
            onCheckedChange={(yes) => set(yes ? [...on, k] : on.filter((x) => x !== k))}
          />
        ))}
      </div>
      <div className="dias grid grid-cols-1 gap-7 lg:grid-cols-2">
        {pane(left, setLeft, 'First language')}
        <div className="hidden lg:block">{pane(right, setRight, 'Second language')}</div>
      </div>
      <p className="type-small text-muted-foreground">
        Every combination you can make here was given to the real NGINX, the real Traefik and a real Kubernetes API, and
        accepted.
      </p>
    </div>
  );
}

const ACCIDENTS = accidents as unknown as {
  id: string;
  say: string;
  of: string;
  better: Side;
  rows: [string, number][];
  why: string;
  learn: string;
}[];
const HURT: Record<string, string> = { down: 'crash', reset: 'crash', silent: 'dead', slow: 'start', fast: 'ill' };

/** The same accident behind each of them. Guess before the bars appear. */
function Accidents() {
  const [k, to] = useState(0);
  const [guess, say] = useState<Record<string, Side>>({});
  const head = useRef<HTMLHeadingElement>(null);
  const a = ACCIDENTS[k];
  const g = guess[a.id];
  useEffect(() => {
    if (g) head.current?.focus({ preventScroll: true });
  }, [g]);
  const pct = (v: number) => `${v > 0 && v < 0.05 ? (v * 100).toFixed(1) : Math.round(v * 100)}%`;
  return (
    <div className="grid gap-5">
      <Tabs value={String(k)} onValueChange={(v) => to(+v)}>
        <TabsList label="Accidents" className="accs">
          {ACCIDENTS.map((x, i) => (
            <TabsTrigger key={x.id} value={String(i)} aria-label={`Accident ${i + 1}`}>
              {i + 1}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <div className="acc">
        <div className="grid content-start gap-4">
          <div className="four" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <i key={i} data-s={i === 1 ? HURT[a.id] : 'ok'} />
            ))}
          </div>
          <Lead>{a.say}</Lead>
          {g ? (
            <>
              <h3 ref={head} tabIndex={-1} className="type-heading">
                {g === a.better
                  ? 'Yes.'
                  : `${a.better === 'same' ? 'There is no difference' : NAME[a.better]}. You said ${g === 'same' ? 'the same' : NAME[g]}.`}
              </h3>
              <p className="text">{rich(a.why)}</p>
              <Row>
                {k < ACCIDENTS.length - 1 && (
                  <Button onClick={() => to(k + 1)}>
                    Next accident
                    <ArrowRight />
                  </Button>
                )}
                <a className="link" href={`#${a.learn}`}>
                  Run it yourself: {experiment(a.learn)?.title}
                </a>
              </Row>
            </>
          ) : (
            <>
              <p className="text">Behind which of the two do your visitors fare better?</p>
              <Row>
                {(['nginx', 'traefik', 'same'] as const).map((v) => (
                  <Button key={v} variant="outline" onClick={() => say({ ...guess, [a.id]: v })}>
                    {NAME[v]}
                  </Button>
                ))}
              </Row>
            </>
          )}
        </div>
        <div className="meas surface self-start px-5 py-4">
          <p>Share of requests where {a.of}</p>
          <table className="bars w-full">
            <tbody>
              {a.rows.slice(0, g ? 9 : 2).map(([n, v]) => (
                <tr key={n}>
                  <th scope="row">{n}</th>
                  <td>
                    <div className="bt">
                      {g && <i data-z={v < 0.005 || undefined} style={{ width: `${v * 100}%` }} />}
                    </div>
                    <b>{g ? pct(v) : '?'}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="type-small text-muted-foreground">
            {g
              ? 'Real programs, default settings unless the name says otherwise.'
              : 'Measured, and hidden until you have guessed.'}
          </p>
        </div>
      </div>
    </div>
  );
}

type Trace = { win?: { to: string }; why?: string; trace: { name: string; won?: boolean; no?: string }[] };

/** Which rule gets the request, and why not the others? */
function Tester() {
  const [path, setPath] = useState('/events/7');
  const [method, setMethod] = useState('GET');
  const [head, setHead] = useState(false);
  const [old, setOld] = useState(false);
  const [off, setOff] = useState<string[]>([]);
  const q = { path: path.startsWith('/') ? path : `/${path}`, method, headers: head ? { 'x-tester': 'yes' } : {} };
  const all = Object.entries(RULES as Record<string, string>);
  const r = resolve(
    all.filter(([k]) => !off.includes(k)).map(([k, t]) => parseRule(k, t)) as never,
    q as never,
    old,
  ) as unknown as Trace;
  return (
    <div className="tester">
      <div className="grid content-start gap-5">
        <div className="flex gap-3">
          <Field label="Method" className="w-28 shrink-0">
            <Select
              items={['GET', 'POST'].map((m) => ({ value: m, label: m }))}
              value={method}
              onValueChange={(m) => m && setMethod(m)}
            />
          </Field>
          <Field label="Path" className="flex-1">
            <Input
              className="font-mono"
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              value={path}
              onValueChange={setPath}
            />
          </Field>
        </div>
        <Switch
          label={
            <>
              Send the header <code>x-tester: yes</code>
            </>
          }
          checked={head}
          onCheckedChange={setHead}
        />
        <div className="tries flex flex-wrap gap-2">
          {(TRY as unknown as [string, string?, boolean?][]).map(([p, m = 'GET', t = false]) => (
            <Button
              key={`${m}${p}${t}`}
              size="sm"
              variant="secondary"
              className="font-mono"
              onClick={() => {
                setPath(p);
                setMethod(m);
                setHead(t);
              }}
            >
              {m === 'POST' ? 'POST ' : ''}
              {p}
              {t ? ' as a tester' : ''}
            </Button>
          ))}
        </div>
        <p className="won" role="status" data-bad={r.win ? undefined : '1'}>
          <b>
            {q.method} {q.path}
          </b>
          {r.win ? (
            <>
              {' goes to '}
              <b>{r.win.to}</b>
              {r.why === 'the only rule that matches' ? ', the only rule that fits.' : `: ${r.why}.`}
            </>
          ) : (
            <>
              {' gets a '}
              <b>404</b> from the gateway. No pod hears of it.
            </>
          )}
        </p>
        <Switch
          label={
            <>
              Read the rules the way ingress-nginx did, with <code>use-regex</code>
            </>
          }
          checked={old}
          onCheckedChange={setOld}
        />
      </div>
      <div className="grid content-start gap-3">
        <p className="type-small text-muted-foreground">
          The order in which they are written does not matter. Switch rules off to see who is next.
        </p>
        <ol className="rules grid gap-2.5">
          {all.map(([k, t]) => {
            const x = r.trace.find((y) => y.name === k);
            return (
              <li
                key={k}
                data-s={!x ? 'off' : x.won ? 'won' : 'no'}
                className={cn(
                  'rounded-surface border px-4 py-3',
                  x?.won ? 'border-success bg-success-soft' : 'border-separator',
                )}
              >
                <Checkbox
                  checked={!off.includes(k)}
                  onCheckedChange={(yes) => setOff(yes ? off.filter((o) => o !== k) : [...off, k])}
                  label={
                    <code className={cn('bg-transparent! p-0! whitespace-pre-wrap', !x && 'line-through opacity-60')}>
                      {t.replace(' -> ', '  →  ').replace(/^([^→]+)$/, '$1  →  web')}
                    </code>
                  }
                  description={!x ? 'switched off' : x.won ? 'gets it' : x.no}
                />
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

const Part = ({
  title,
  lead,
  desk,
  children,
}: {
  title: string;
  lead?: string;
  desk?: boolean;
  children: ReactNode;
}) => (
  <Band tone={desk ? 'desk' : 'paper'}>
    <h2 className="type-title">{title}</h2>
    {lead && <p className="text mt-3">{lead}</p>}
    <div className="mt-7">{children}</div>
  </Band>
);
const Go = ({ href, icon, children }: { href: string; icon: ReactNode; children: ReactNode }) => (
  <li className="border-separator border-b">
    <a
      href={href}
      className="type-label flex min-h-12 items-center gap-3 px-1.5 py-2 text-foreground no-underline hover:bg-accent"
    >
      {icon}
      {children}
    </a>
  </li>
);

export function DoorPage() {
  return (
    <>
      <Band tone="wall" className="py-8">
        <div className="mb-8 grid gap-4">
          <h1 className="type-title">The front door</h1>
          <Lead>
            NGINX and Traefik are programs that handle requests. Gateway API is a way of writing down what you want from
            such a program. They are compared as if you had to choose one of three. They answer{' '}
            <strong>two different questions</strong>.
          </Lead>
        </div>
        <FrontDoorPicture />
      </Band>
      <Part
        title="Say it once, read it four ways"
        lead="Pick what you want. The lines that do it light up, in each language."
      >
        <Dialects />
      </Part>
      <Part
        title="Who obeys which line?"
        lead="Kubernetes accepts all of these lines. That does not mean that the program behind them does what they say, and a line that is ignored gives no error."
      >
        <Table label="Which program carries out which part of an HTTPRoute">
          <TableHeader>
            <TableRow>
              <TableHead>In the HTTPRoute</TableHead>
              {OBEYS.who.map((x) => (
                <TableHead key={x}>{x}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {(OBEYS.what as [string, ...boolean[]][]).map(([line, ...yes]) => (
              <TableRow key={line}>
                <TableCell>{rich(line)}</TableCell>
                {yes.map((y, i) => (
                  <TableCell key={OBEYS.who[i]}>
                    <Badge tone={y ? 'success' : 'destructive'}>{y ? 'Yes' : 'No'}</Badge>
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <p className="type-small mt-4 text-muted-foreground">
          As of December 2026, from their own documentation and code. Look it up for the version you run.
        </p>
      </Part>
      <Part
        desk
        title="Break something behind each of them"
        lead="On a good day nobody can tell the two apart. We did the same five things to four small servers behind the real NGINX 1.30 and the real Traefik 3.8."
      >
        <Accidents />
      </Part>
      <Part
        title="Who gets this request?"
        lead="Several rules can fit one request. In Gateway API the most specific one wins: exact path, then the longest prefix, then a named method, then the most headers."
      >
        <Tester />
      </Part>
      <Part title="Which one do you need?">
        <dl>
          {(WHICH as unknown as [string, string][]).map(([a, b]) => (
            <div
              key={a}
              className="grid grid-cols-1 gap-x-8 gap-y-1 border-separator border-t py-4 md:grid-cols-[4fr_8fr]"
            >
              <dt className="type-subheading">{a}</dt>
              <dd className="text">{rich(b)}</dd>
            </div>
          ))}
        </dl>
      </Part>
      <Part
        desk
        title="Now with traffic"
        lead="The same proxies stand in front of the simulated shop. Say what will happen, then run it."
      >
        <div className="two [--left:7fr] [--right:5fr]">
          <ul>
            {(CHAPTER as string[]).map((id) => {
              const e = experiment(id) as Experiment;
              return (
                <Go key={id} href={`#${id}`} icon={<KindIcon of={e.predict.type} />}>
                  {e.title}
                </Go>
              );
            })}
          </ul>
          <div>
            <h3 className="type-subheading mb-2">On call at the front door</h3>
            <ul>
              {['half-migrated', 'every-ship', 'five-are-fine'].map((id) => (
                <Go key={id} href={`#incident-${id}`} icon={<Siren className="size-5 text-muted-foreground" />}>
                  {incident(id)?.title}
                </Go>
              ))}
            </ul>
          </div>
        </div>
      </Part>
    </>
  );
}
