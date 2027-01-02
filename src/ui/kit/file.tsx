// A real file you can change, next to what it builds. Press a line to read what
// it is for. Change a value, then break something and see what the file does.

import { Check, Circle, CircleCheck, Copy } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { added, filled, lines, noteFor } from '../../content/files.js';
import type { Bench, Knob, Spot as Puzzle, State } from './content';
import { Button, cn, IconButton, Select, Tabs, TabsList, TabsTrigger } from './design';
import { Actions } from './figure';
import { copy, Lead, Picture, Row } from './ui';
import { rich } from './words';

const TINT =
  /("[^"]*"|'[^']*'|`[^`]*`)|((?:^|\s)(?:#|\/\/|--\s).*$)|(\b\d+(?:\.\d+)?[a-zA-Z%]*\b)|(^\s*-?\s*[\w./-]+(?=:(?:\s|$)))/g;
function tint(t: string): ReactNode[] {
  const out: ReactNode[] = [];
  let i = 0;
  for (const m of t.matchAll(TINT)) {
    out.push(
      t.slice(i, m.index),
      <span key={m.index} className={m[1] ? 'c-s' : m[2] ? 'c-c' : m[3] ? 'c-n' : 'c-k'}>
        {m[0]}
      </span>,
    );
    i = m.index + m[0].length;
  }
  return [...out, t.slice(i)];
}

/** Just the file, with an explanation behind each line. */
function FileView({
  file,
  text,
  before,
  notes = [],
  knobs = {},
  state = {},
  change,
  on,
  pick,
  quiet,
}: {
  file: string;
  text: string;
  before?: string;
  notes?: [string, string][];
  knobs?: Record<string, Knob>;
  state?: State;
  change?: (d: State) => void;
  on: number;
  pick: (i: number) => void;
  quiet?: boolean;
}) {
  const list = useRef<HTMLOListElement>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(t);
  }, [copied]);
  const rows = lines(text) as string[];
  const fresh = before === undefined ? new Set<number>() : (added(lines(before), rows) as Set<number>);
  const step = (d: number) => {
    for (let i = on + d; i >= 0 && i < rows.length; i += d)
      if (noteFor(notes, rows, i, true)) {
        pick(i);
        list.current?.children[i].scrollIntoView({ block: 'nearest' });
        return;
      }
  };
  const note = on >= 0 ? noteFor(notes, rows, on) : null;
  return (
    <div className="file surface overflow-clip" data-mode="dark">
      <div className="card-header flex items-center justify-between gap-3 border-separator border-b py-1 ps-4 pe-1.5">
        <span className="type-small truncate font-mono">{file}</span>
        <IconButton
          size="sm"
          label={copied ? 'Copied' : 'Copy the file'}
          icon={copied ? <Check /> : <Copy />}
          onClick={() =>
            copy(filled(rows.join('\n'), state)).then(
              () => setCopied(true),
              () => {},
            )
          }
        />
      </div>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: lets keyboard users scroll */}
      <div className="max-h-[33rem] overflow-auto" tabIndex={0} role="group" aria-label={file}>
        <ol className="code2" ref={list} data-prose={/\.(md|txt)$/.test(file) || undefined}>
          {rows.map((row, i) => (
            // livery-allow clickable: the number of the line is a button, the rest only makes it a bigger target
            <li
              key={i}
              data-new={fresh.has(i) || undefined}
              data-on={i === on || undefined}
              onClick={(e) => {
                if (!(e.target as Element).closest('.value')) pick(i);
              }}
            >
              {/* livery-allow native-control: a line number in a file */}
              <button type="button" className="ln" aria-label={`Explain line ${i + 1}`}>
                {i + 1}
              </button>
              <code>
                {row.split(/(⟦\w+⟧)/).map((part, j) => {
                  const k = part.match(/^⟦(\w+)⟧$/)?.[1];
                  if (!k) return <span key={j}>{tint(part)}</span>;
                  const K = knobs[k];
                  return (
                    <span key={j} className="value">
                      <Select
                        size="sm"
                        aria-label={K.label || k}
                        items={K.of.map((v, n) => ({ value: String(n), label: v === '' ? '(nothing)' : String(v) }))}
                        value={String(K.of.indexOf(state[k]))}
                        onValueChange={(n) => n !== null && change?.({ [k]: K.of[+n] })}
                      />
                    </span>
                  );
                })}
              </code>
            </li>
          ))}
        </ol>
      </div>
      {!quiet && (
        <div className="border-separator border-t px-4 pt-3 pb-4">
          <p className="mb-3 min-h-[3.2em]" role="status">
            {on < 0 ? (
              <span className="text-muted-foreground">Press a line to see what it is for.</span>
            ) : (
              <>
                <strong>Line {on + 1}. </strong>
                {rich(note || 'Part of the lines above it.')}
              </>
            )}
          </p>
          {notes.length > 0 && (
            <Row>
              <Button size="sm" variant="outline" onClick={() => step(1)}>
                Explain the next line
              </Button>
              <Button size="sm" variant="ghost" disabled={on < 1} onClick={() => step(-1)}>
                Back
              </Button>
            </Row>
          )}
        </div>
      )}
    </div>
  );
}

export function Workbench({ of: B }: { of: Bench }) {
  const [s, set] = useState<State>(() => ({
    rung: 0,
    ...Object.fromEntries(Object.entries(B.knobs || {}).map(([k, v]) => [k, v.v ?? v.of[0]])),
    ...B.state,
    ...B.rungs[0].with,
  }));
  const [on, pick] = useState(-1);
  const done = useRef(new Set<number>()).current;
  const i = s.rung as number;
  const rung = B.rungs[i];
  const change = (d: State) =>
    set((old) => {
      const next = { ...old, ...d };
      return Object.keys(d).some((k) => k in (B.knobs || {})) ? { ...next, ...B.touched?.(next) } : next;
    });
  const view = B.show?.(s);
  B.goals?.forEach(([, ok], n) => {
    if (ok(s)) done.add(n);
  });
  return (
    <div className="two mt-5">
      <div className="col-span-full grid gap-4">
        {B.rungs.length > 1 && (
          <Tabs
            value={String(i)}
            onValueChange={(v) => {
              pick(-1);
              set((old) => ({ ...old, ...B.state, ...B.rungs[+v].with, rung: +v }));
            }}
          >
            <TabsList label="Version of the file">
              {B.rungs.map((r, n) => (
                <TabsTrigger key={r.name} value={String(n)}>
                  {n + 1}. {r.name}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        )}
        <p className="text">{rich(rung.why)}</p>
      </div>
      <FileView
        file={B.file}
        text={rung.text}
        before={i ? B.rungs[i - 1].text : undefined}
        notes={B.notes}
        knobs={B.knobs}
        state={s}
        change={change}
        on={on}
        pick={pick}
      />
      {view && (
        <div className="lg:sticky lg:top-24">
          <Picture spec={B} view={view} />
          <p className="mt-5 mb-3.5 type-body min-h-[3.2em] font-medium" role="status">
            {rich(view.say ?? '')}
          </p>
          {B.acts && <Actions acts={B.acts} state={s} change={change} />}
          {B.goals && (
            <div className="mt-6 border-separator border-t pt-4">
              <h3 className="type-subheading">{B.goalsTitle || 'Can you make it do this?'}</h3>
              <ul className="mt-2 grid gap-2">
                {B.goals.map(([t], n) => (
                  <li key={t} className="flex gap-2.5" data-ok={done.has(n) || undefined}>
                    {done.has(n) ? (
                      <CircleCheck className="mt-0.5 size-5 shrink-0 text-success-text" aria-label="Done:" />
                    ) : (
                      <Circle className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-label="Open:" />
                    )}
                    <span>{rich(t)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Find the line that is wrong. */
export function Spot({ of: P }: { of: Puzzle }) {
  const [on, pick] = useState(-1);
  const [asked, ask] = useState<number | null>(null);
  const right = asked === P.line - 1;
  return (
    <div className="grid max-w-3xl gap-4">
      <Lead>{rich(P.q)}</Lead>
      <FileView file={P.file} text={P.text} on={on} pick={pick} quiet />
      <Button className="justify-self-start" onClick={() => ask(on)}>
        This line is wrong
      </Button>
      <p role="status" className={cn('text', asked === null && 'hidden')}>
        {asked === null ? null : asked < 0 ? (
          'Press a line in the file first.'
        ) : right ? (
          <>
            <CircleCheck className="me-2 inline size-5 align-[-0.2em] text-success-text" />
            <strong>That is the one. </strong>
            {rich(P.why)}
          </>
        ) : (
          <>
            Line {asked + 1} is fine. {rich(P.hint)}
          </>
        )}
      </p>
    </div>
  );
}
