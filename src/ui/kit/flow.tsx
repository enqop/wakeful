// The picture on the front door page: rules travel down, visitors travel across.

import { type ReactNode, type Ref, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ENGINES, IMPOSSIBLE, PAIRS, WRITTEN } from '../../content/door.js';
import { Button } from './design';
import { calm, Row, Seg } from './ui';
import { rich } from './words';

type What = keyof typeof WRITTEN;
type Engine = keyof typeof ENGINES;
const names = <T extends string>(of: Record<T, { name: string }>) =>
  (Object.entries(of) as [T, { name: string }][]).map(([k, v]) => [k, v.name] as const);

function Plate({
  at,
  name,
  read,
  bad,
  outside,
  ref,
  children,
}: {
  at: string;
  name: string;
  read?: string;
  bad?: 'bad' | 'warn' | null;
  outside?: boolean;
  ref: Ref<HTMLDivElement>;
  children: ReactNode;
}) {
  return (
    <div ref={ref} className={`st ${at}${outside ? ' outside' : ''}`} data-bad={bad || undefined}>
      <span className="np">
        <b>{name}</b>
        <span className="read">{read}</span>
      </span>
      <span className="in">{children}</span>
    </div>
  );
}

export function FrontDoorPicture() {
  const [what, setWhat] = useState<What>('gateway');
  const [engine, setEngine] = useState<Engine>('nginx');
  const [wrote, setWrote] = useState(12);
  const [runs, setRuns] = useState(12);
  const [reader, setReader] = useState(true);
  const [proxy, setProxy] = useState(true);
  const [sent, send] = useState(0); // counts the rules on their way down
  const pic = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const parts = useRef<Record<string, HTMLDivElement | null>>({});
  const at = (k: string) => (el: HTMLDivElement | null) => {
    parts.current[k] = el;
  };
  const [size, setSize] = useState(0);
  const [wires, setWires] = useState<{ d: string; cls: string }[]>([]);

  const P = (PAIRS as unknown as Record<string, [string | null, boolean, string] | undefined>)[`${what}+${engine}`];
  const stopped = !reader && !!P?.[1];
  const behind = wrote !== runs;
  const works = !!P && proxy;
  const lone = !!P && !P[0];

  useEffect(() => {
    if (!pic.current) return;
    const ro = new ResizeObserver(([e]) => setSize(e.contentRect.width));
    ro.observe(pic.current);
    return () => ro.disconnect();
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the wires follow the boxes, and those move with the width and the words
  useLayoutEffect(() => {
    const r = pic.current?.getBoundingClientRect();
    if (!r?.width) return;
    const dot = (k: string, x: number, y: number) => {
      const q = (parts.current[k] as HTMLElement).getBoundingClientRect();
      return `${q.left - r.left + q.width * x} ${q.top - r.top + q.height * y}`;
    };
    const line = (a: string, b: string, cls: string) => ({ d: `M${a}L${b}`, cls });
    const pipe = (a: string, b: string, on: boolean) => [
      line(a, b, 'pipe-e'),
      line(a, b, on ? 'pipe-i' : 'pipe-i dry'),
      ...(on ? [line(a, b, works ? 'pipe-d' : 'pipe-d bad')] : []),
    ];
    setWires([
      ...pipe(dot('who', 1, 0.5), dot('eng', 0, 0.5), !!P),
      ...pipe(dot('eng', 1, 0.5), dot('pods', 0, 0.5), works),
      ...(lone
        ? [line(dot('doc', 0.5, 1), dot('eng', 0.5, 0), 'rule')]
        : [
            line(dot('doc', 0.5, 1), dot('mid', 0.5, 0), P ? 'rule' : 'rule cut'),
            line(dot('mid', 0.5, 1), dot('eng', 0.5, 0), !P || stopped ? 'rule cut' : 'rule'),
          ]),
    ]);
  }, [size, what, engine, wrote, runs, stopped, proxy]);

  // A changed rule travels down, and only then does the proxy know about it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new rule starts a journey
  useEffect(() => {
    if (!sent || !P || stopped || !proxy) return;
    const t = setTimeout(() => setRuns(wrote), calm() ? 0 : 900);
    let raf = 0;
    const paths = [...(svg.current?.querySelectorAll<SVGPathElement>('.rule') ?? [])];
    const L = paths.map((p) => p.getTotalLength());
    const all = L.reduce((x, y) => x + y, 0);
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    if (!calm() && paths.length) {
      dot.setAttribute('r', '7');
      dot.setAttribute('class', 'pulse');
      svg.current?.append(dot);
      const t0 = performance.now();
      const step = (now: number) => {
        let d = ((now - t0) / 850) * all;
        if (d >= all) return dot.remove();
        let i = 0;
        while (d > L[i]) d -= L[i++];
        const p = paths[i].getPointAtLength(Math.max(0, d));
        dot.setAttribute('cx', String(p.x));
        dot.setAttribute('cy', String(p.y));
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
      dot.remove();
    };
  }, [sent]);

  const anew = () => {
    setReader(true);
    setProxy(true);
    setRuns(wrote);
  };
  const W = WRITTEN[what];
  return (
    <div className="doorpic two items-center [--left:5fr] [--right:7fr]">
      <div className="grid gap-5">
        <div className="grid gap-2">
          <h2 className="type-subheading">You write</h2>
          <Seg
            label="What you write"
            options={names(WRITTEN)}
            value={what}
            onPick={(v) => {
              setWhat(v);
              anew();
            }}
          />
        </div>
        <div className="grid gap-2">
          <h2 className="type-subheading">The work is done by</h2>
          <Seg
            label="What does the work"
            options={names(ENGINES)}
            value={engine}
            onPick={(v) => {
              setEngine(v);
              anew();
            }}
          />
        </div>
        <p className="text lg:min-h-[8.2em]" role="status">
          {rich(
            !P
              ? (IMPOSSIBLE(what, engine) as string)
              : !proxy
                ? 'The proxy is the only thing here that a visitor ever touches, so this one hurts at once. Run at least two, on different machines.'
                : stopped
                  ? behind
                    ? `You wrote version ${wrote}. The proxy still runs ${runs}, and no visitor notices. **Rules stop moving, visitors do not.** It gets dangerous slowly: new pods are not on its list, and old ones are.`
                    : 'The controller is gone, and every visitor is still served. Now change a rule.'
                  : P[2],
          )}
        </p>
        <Row>
          <Button
            disabled={!P}
            onClick={() => {
              setWrote(wrote + 1);
              send(sent + 1);
            }}
          >
            Change a rule
          </Button>
          <Button
            variant="outline"
            disabled={!P?.[1] || !proxy}
            onClick={() => {
              setReader(!reader);
              if (!reader) send(sent + 1);
            }}
          >
            {stopped ? 'Start the controller' : 'Stop the controller'}
          </Button>
          <Button
            variant="outline"
            disabled={!P}
            onClick={() => {
              setProxy(!proxy);
              if (!proxy && reader) setRuns(wrote);
            }}
          >
            {proxy ? 'Crash the proxy' : 'Start the proxy'}
          </Button>
        </Row>
      </div>
      <div className="flow" ref={pic}>
        <svg ref={svg} className="wires" aria-hidden="true">
          {wires.map((x, i) => (
            <path key={i} className={x.cls} d={x.d} />
          ))}
        </svg>
        <span className="way w-down">
          <b>Rules go down</b>the control plane
        </span>
        <span className="way w-across">
          <b>Visitors go across</b>the data plane
        </span>
        <Plate at="p-doc" ref={at('doc')} name={W.name} read={`version ${wrote}`}>
          <span className="note">{W.sub}: “www goes to web”</span>
        </Plate>
        {!lone && (
          <Plate at="p-mid" ref={at('mid')} name={P ? P[0] || '' : 'Nobody'} bad={!P || stopped ? 'bad' : null}>
            <span className="note">
              {!P
                ? 'no such translator'
                : stopped
                  ? 'stopped'
                  : P[1]
                    ? 'reads the rules, writes the proxy’s own configuration'
                    : 'reads the rules from inside the proxy'}
            </span>
          </Plate>
        )}
        <Plate at="p-who" ref={at('who')} name="Visitors" outside bad={works ? null : 'bad'}>
          <span className="note">{!P ? 'nowhere to go' : proxy ? 'all served' : 'nobody gets in'}</span>
        </Plate>
        <Plate
          at="p-eng"
          ref={at('eng')}
          name={ENGINES[engine].name}
          read={works ? `runs ${runs}` : ''}
          bad={!works ? 'bad' : behind ? 'warn' : null}
        >
          <span className="note">
            {!P ? 'has no rules' : !proxy ? 'crashed' : behind ? 'still on the old rules' : 'handles every request'}
          </span>
        </Plate>
        <Plate at="p-pods" ref={at('pods')} name="web">
          <span className="lamps">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <i key={n} data-s="ok" />
            ))}
          </span>
          <span className="note">{works ? 'get their requests' : 'healthy, and idle'}</span>
        </Plate>
      </div>
    </div>
  );
}
