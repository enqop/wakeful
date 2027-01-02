// The few pieces that several pages share, made from the design system.

import { ArrowRight, Check } from 'lucide-react';
import { type ComponentProps, type ReactNode, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { bird } from '../draw/bird.js';
import { picture } from '../draw/picture.js';
import * as store from '../store.js';
import {
  type Acts,
  after,
  experiment,
  type Frame,
  incident,
  lesson,
  type State,
  type Stop,
  type View,
  type World,
} from './content';
import { Badge, ButtonLink, cn, RadioGroup, ToggleGroup } from './design';
import { bare } from './words';

/** Puts a drawing, which is a plain DOM node, on the page. */
export function Mount({ node, className }: { node: Element; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    box.current?.append(node);
    return () => node.remove();
  }, [node]);
  return <div ref={box} className={className} />;
}

/** Makes something once, and clears it away with the page. */
export function useThing<T extends { destroy?: () => void }>(make: () => T): T {
  const [thing] = useState(make);
  useEffect(() => () => thing.destroy?.(), [thing]);
  return thing;
}

/** Calls the newest version of a function from a drawing that was made once. */
export function useNewest<A extends unknown[], R>(f: (...a: A) => R) {
  const ref = useRef(f);
  ref.current = f;
  return useState(
    () =>
      (...a: A) =>
        ref.current(...a),
  )[0];
}

/** The logbook. The page draws itself again when something is written into it. */
export function useBook() {
  const [, again] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const stop = store.onchange(again);
    return () => void stop();
  }, []);
  return store.get() as unknown as {
    preds: { id: string; at: number; right: boolean; conf: number }[];
    quiz: Record<string, { at: number; right: boolean; step: number }>;
    incidents: { id: string; at: number; healed: boolean; secs: number; conf?: number; named?: boolean }[];
    said: Record<string, { text: string; at: number; before?: string; had?: string[] }>;
  };
}

export function Picture({ spec, view, className }: { spec: State; view: View; className?: string }) {
  const pic = useThing(() => picture(spec) as { el: Element; update: (v: View) => void; destroy: () => void });
  useLayoutEffect(() => pic.update(view));
  return <Mount node={pic.el} className={className} />;
}

/** A band of the page: the wall with the board, something to read, or a desk to work at. */
export function Band({
  tone = 'paper',
  className,
  ...props
}: ComponentProps<'section'> & { tone?: 'wall' | 'paper' | 'desk' }) {
  return <section data-tone={tone} className={cn('band', className)} {...props} />;
}

/** A piece of wall inside something else. */
export const Wall = ({ className, ...props }: ComponentProps<'div'>) => (
  <div className={cn('wall', className)} {...props} />
);

/** The first lines of a page of text. */
export function Opening({ title, crumb, children }: { title: ReactNode; crumb?: ReactNode; children: ReactNode }) {
  return (
    <Band tone="wall" className="py-10 sm:py-14">
      <div className="enter-list grid grid-cols-1 gap-4">
        {crumb}
        <h1 className="type-display max-w-[18ch]">{title}</h1>
        {children}
      </div>
    </Band>
  );
}
export const Lead = ({ className, ...props }: ComponentProps<'p'>) => (
  <p className={cn('type-lead max-w-[64ch]', className)} {...props} />
);
export const Row = ({ className, ...props }: ComponentProps<'div'>) => (
  <div className={cn('flex flex-wrap items-center gap-3', className)} {...props} />
);

export type Mood = 'calm' | 'watch' | 'page';
/** The bird on the night shift. Its eyes say how the system is doing. */
export function Bird({ size, mood = 'calm', className }: { size: number; mood?: Mood; className?: string }) {
  const [node] = useState(() => bird(size, mood) as SVGElement);
  useLayoutEffect(() => node.setAttribute('data-mood', mood), [node, mood]);
  return <Mount node={node} className={className} />;
}
/** The one in the header follows whatever is running on the page. */
export const setMood = (mood: Mood) => document.querySelector('header .bird')?.setAttribute('data-mood', mood);

/** One of a few short options. Values can be anything. */
export function Seg<T>({
  options,
  value,
  onPick,
  ...props
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T | null;
  onPick: (v: T) => void;
  size?: 'sm' | 'default';
  disabled?: boolean;
  className?: string;
}) {
  const i = options.findIndex(([v]) => v === value);
  return (
    <ToggleGroup
      {...props}
      className={cn(
        'flex-wrap',
        // Four long answers make two rows of two on a phone, not three and one.
        options.length === 4 &&
          options.reduce((n, [, label]) => n + label.length, 0) > 26 &&
          'max-sm:grid max-sm:w-full max-sm:grid-cols-2',
        props.className,
      )}
      items={options.map(([, label], k) => ({ value: String(k), label }))}
      value={i < 0 ? '' : String(i)}
      onValueChange={(k) => onPick(options[+k][0])}
    />
  );
}
export const SURE = [
  [25, 'Guessing'],
  [50, 'Leaning'],
  [75, 'Fairly sure'],
  [95, 'Certain'],
] as const;

/**
 * Answers to pick from. With `right` set, it shows which one it was. A pick is final, so the arrow
 * keys only move through the answers, and Enter, the space bar or a press decides. With `open`,
 * nothing is final yet, and every move is a pick.
 */
export function Answers({
  label,
  options,
  picked,
  onPick,
  right,
  word = 'The better answer',
  open = false,
}: {
  label: string;
  options: string[];
  picked: number | null;
  onPick: (i: number) => void;
  right?: number;
  word?: string;
  open?: boolean;
}) {
  const over = right !== undefined;
  const [at, move] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const arrows = useRef(false);
  const said = useRef(false);
  const decide = (i: number) => {
    if (over || said.current) return;
    said.current = !open;
    onPick(i);
  };
  /** Which answer an event is about. */
  const of = (e: { target: EventTarget }, what: string) => {
    const el = (e.target as Element).closest(what);
    return el ? [...(box.current?.querySelectorAll(what) ?? [])].indexOf(el) : -1;
  };
  return (
    // livery-allow clickable: only listens to what happens in the answers below it
    <div
      ref={box}
      className="grid gap-2"
      onKeyDownCapture={(e) => {
        if (over || open) return;
        if (e.key.startsWith('Arrow')) {
          arrows.current = true;
          setTimeout(() => {
            arrows.current = false;
          }, 60);
        } else if (e.key === 'Enter' || e.key === ' ') {
          const i = of(e, '[role=radio]');
          if (i < 0) return;
          e.preventDefault();
          e.stopPropagation();
          decide(i);
        }
      }}
      onClick={(e) => {
        // The one the arrow keys stopped at is selected already, so pressing it changes nothing.
        if (!open && !arrows.current && at !== null && of(e, 'label') === at) decide(at);
      }}
    >
      <RadioGroup
        variant="card"
        label={bare(label)}
        hideLabel
        readOnly={over}
        className="gap-2"
        value={String(picked ?? at ?? '')}
        onValueChange={(v) => {
          if (arrows.current) move(+v);
          else decide(+v);
        }}
        items={options.map((o, i) => ({
          value: String(i),
          label: bare(o),
          trailing: !over ? undefined : i === right ? (
            <Badge tone="success">
              <Check />
              {i === picked ? 'Your answer, and right' : word}
            </Badge>
          ) : i === picked ? (
            <Badge>Your answer</Badge>
          ) : undefined,
        }))}
      />
      {!open && (
        <p role="status" className={cn('type-small text-muted-foreground', (over || at === null) && 'sr-only')}>
          {!over && at !== null && 'Press Enter to give this answer.'}
        </p>
      )}
    </div>
  );
}

/** What a place on the path is called, and where it leads. */
export function place(x: Stop | undefined) {
  if (!x) return null;
  const name =
    x.kind === 'lesson'
      ? lesson(x.id)?.title
      : x.kind === 'check'
        ? `The check for “${x.stage.name}”`
        : x.kind === 'try'
          ? experiment(x.id)?.title
          : `Incident: ${incident(x.id)?.title}`;
  return { name: name ?? '', href: `#${x.hash}` };
}
/** The way on from here. */
export function Onward({ from }: { from: string }) {
  const n = place(after(from)) ?? { name: '', href: '#learn' };
  return (
    <ButtonLink href={n.href} className="h-auto min-h-(--control-height) shrink whitespace-normal py-1.5">
      {n.name ? `Next: ${n.name}` : 'Back to the path'}
      <ArrowRight />
    </ButtonLink>
  );
}
export const Out = (props: ComponentProps<'a'>) => <a className="link" target="_blank" rel="noopener" {...props} />;

/** Whether the page is narrower than this. */
export function useNarrow(px: number) {
  const [mq] = useState(() => matchMedia(`(max-width: ${px}px)`));
  const [yes, set] = useState(mq.matches);
  useEffect(() => {
    const on = () => set(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [mq]);
  return yes;
}

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const copy = (text: string) => navigator.clipboard.writeText(text);

/** A running world, as src/ui/draw/live.js makes it. */
export type Running = {
  w: World;
  f: Frame;
  log: (Record<string, unknown> & { at: number; line?: string })[];
  timer: unknown;
  onframe: ((f: Frame, w: World) => void) | null;
  onstep: ((w: World) => void) | null;
  act: (acts: Acts, line?: string) => void;
  step: (n?: number) => void;
  play: () => void;
  stop: () => void;
  reset: () => void;
  pace: (speed: number) => void;
};
