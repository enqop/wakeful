// Two kinds of picture you can touch. A toy has buttons and no end. A walk goes
// one step at a time, and somewhere on the way asks what happens next.

import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Act, Figure as Any, State, Toy, View, Walk } from './content';
import { Button, Slider } from './design';
import { Answers, calm, Picture, Row } from './ui';
import { rich } from './words';

/** Buttons and sliders that change a state. The third part of an act is what happens a moment later. */
export function Actions({ acts, state, change }: { acts: Act[]; state: State; change: (d: State) => void }) {
  const timer = useRef(0);
  const now = useRef(state);
  now.current = state;
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Row className="acts">
      {acts.map((a, i) =>
        'slide' in a ? (
          <Slider
            key={a.slide}
            label={a.label}
            min={a.min}
            max={a.max}
            step={a.step ?? 1}
            value={state[a.slide]}
            format={a.say ?? String}
            onValueChange={(v) => change({ [a.slide]: v })}
            className="max-w-xl basis-full"
          />
        ) : (
          <Button
            key={i}
            variant="outline"
            onClick={() => {
              const [, first, later] = a;
              clearTimeout(timer.current);
              change(first(state));
              if (later) timer.current = window.setTimeout(() => change(later(now.current)), calm() ? 900 : 1500);
            }}
          >
            {typeof a[0] === 'function' ? a[0](state) : a[0]}
          </Button>
        ),
      )}
    </Row>
  );
}

function ToyFigure({ of: F }: { of: Toy }) {
  const [s, set] = useState<State>({ ...F.state });
  const view = F.show(s);
  return (
    <div className="fig">
      <Picture spec={F} view={view} />
      <p className="mt-5 mb-3.5 type-body min-h-[3.2em] font-medium" role="status">
        {rich(view.say ?? '')}
      </p>
      <Actions acts={F.acts} state={s} change={(d) => set((old) => ({ ...old, ...d }))} />
    </div>
  );
}

/** Everything the steps up to `k` have changed. */
function at(F: Walk, k: number): View {
  const boxes: Record<string, State> = Object.fromEntries(Object.entries(F.nodes).map(([id, b]) => [id, { id, ...b }]));
  for (const st of F.steps.slice(0, k + 1))
    for (const [id, p] of Object.entries(st.set || {})) boxes[id] = { ...(boxes[id] || { id, name: id }), ...p };
  const st = F.steps[k];
  for (const id of st.hot || []) boxes[id] = { ...boxes[id], hot: true };
  return { boxes: Object.values(boxes).filter((b) => !b.gone), go: st.go };
}

function WalkFigure({ of: F }: { of: Walk }) {
  const [k, to] = useState(0);
  const [said, say] = useState<Record<number, number>>({});
  const st = F.steps[k];
  const last = k === F.steps.length - 1;
  const open = st.ask && said[k] === undefined;
  return (
    <div className="fig walk">
      <Picture spec={F} view={at(F, k)} />
      <div className="walkbar surface mt-5 px-5 pt-4 pb-5">
        <div className="mb-4 type-body min-h-[5.2em]" role="status">
          <p>{rich(st.say)}</p>
          {st.ask && (
            <div className="mt-3 grid gap-3" key={k}>
              <p className="font-semibold">{rich(st.ask.q)}</p>
              <Answers
                label={st.ask.q}
                options={st.ask.of}
                picked={said[k] ?? null}
                onPick={(i) => say({ ...said, [k]: i })}
                right={open ? undefined : st.ask.a}
              />
              {!open && <p>{rich(st.ask.why)}</p>}
            </div>
          )}
        </div>
        <Row>
          <Button variant="outline" disabled={k === 0} onClick={() => to(k - 1)}>
            <ArrowLeft />
            Back
          </Button>
          <Button disabled={open} onClick={() => to(last ? 0 : k + 1)}>
            {last ? (
              <>
                <RotateCcw />
                From the start
              </>
            ) : (
              <>
                Next
                <ArrowRight />
              </>
            )}
          </Button>
          <span className="text-muted-foreground">
            {k + 1} of {F.steps.length}
          </span>
        </Row>
      </div>
    </div>
  );
}
export const Figure = ({ of: F }: { of: Any }) =>
  F.steps ? <WalkFigure of={F as Walk} /> : <ToyFigure of={F as Toy} />;
