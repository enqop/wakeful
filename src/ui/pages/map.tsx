// The map: every part, every line between them, and four ways to walk it.

import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { around, JOURNEYS, LINKS, lesson, MAP, WIRES, wire } from '../kit/content';
import { sentence } from '../kit/corner';
import { Button, ButtonLink } from '../kit/design';
import { Band, Lead, Picture, Row, Seg, useNarrow } from '../kit/ui';
import { rich } from '../kit/words';

const SPEC = {
  at: Object.fromEntries(Object.entries(MAP).map(([id, p]) => [id, p.at])),
  tall: Object.fromEntries(Object.entries(MAP).map(([id, p]) => [id, p.tall])),
  wires: WIRES,
  min: 125,
  bare: true, // on a phone, only the lines that matter right now
};

export function MapPage() {
  const [trip, setTrip] = useState<string | null>(JOURNEYS[0].id);
  const [k, setK] = useState(0);
  const [sel, pick] = useState<string | null>(null);
  const small = useNarrow(800);
  const [all, setAll] = useState(false);
  const J = JOURNEYS.find((j) => j.id === trip);
  const step = J?.steps[k];
  const last = !!J && k === J.steps.length - 1;
  const near = sel ? around([sel]) : [];
  const on = new Set([
    ...(J ? J.steps.slice(0, k + 1).flatMap(([w]) => w.split('>')) : []),
    ...near.flatMap((l) => [l[0], l[1]]),
  ]);
  // A phone shows only who takes part in this journey, in the order they come in.
  const cast = useMemo(
    () => (small && !all && J ? [...new Set(J.steps.flatMap(([w]) => w.split('>')))] : null),
    [small, all, J],
  );
  const spec = useMemo(
    () => (cast ? { ...SPEC, tall: Object.fromEntries(cast.map((id, i) => [id, [i % 2, i >> 1]])) } : SPEC),
    [cast],
  );
  return (
    <Band tone="wall" className="py-8">
      <div className="grid gap-5">
        <h1 className="type-title">How it all connects</h1>
        <Lead>
          {Object.keys(MAP).length} parts, {LINKS.length} lines. Nobody learns this by heart. Follow somebody through it
          instead.
        </Lead>
        <Seg
          label="A way through the map"
          options={JOURNEYS.map((j) => [j.id, j.name] as const)}
          value={trip}
          onPick={(v) => {
            setTrip(v);
            pick(null);
            setK(0);
          }}
        />
        <div role="status" className="mapcard surface px-5 py-4">
          {sel ? (
            <div className="grid gap-3">
              <h2 className="type-heading">{MAP[sel].name}</h2>
              <Lead>{MAP[sel].is}</Lead>
              <ul className="bullets">
                {near.map((l) => (
                  <li key={wire(l)}>
                    <strong>{sentence(l)}. </strong>
                    {l[3]}
                  </li>
                ))}
              </ul>
              {MAP[sel].lessons.length > 0 && (
                <p>
                  Lessons:{' '}
                  {MAP[sel].lessons.map((id, i) => (
                    <span key={id}>
                      {i > 0 && ', '}
                      <a className="link" href={`#learn-${id}`}>
                        {lesson(id)?.name}
                      </a>
                    </span>
                  ))}
                </p>
              )}
            </div>
          ) : J && step ? (
            <div className="grid gap-3">
              <h2 className="type-heading">{J.line}</h2>
              <Lead>{rich(step[1])}</Lead>
              {last && <p className="text">{rich(J.end)}</p>}
              <Row>
                <Button variant="outline" disabled={k === 0} onClick={() => setK(k - 1)}>
                  <ArrowLeft />
                  Back
                </Button>
                <Button onClick={() => setK(last ? 0 : k + 1)}>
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
                  {k + 1} of {J.steps.length}
                </span>
              </Row>
            </div>
          ) : (
            <div className="grid gap-2">
              <h2 className="type-heading">Press a part, or choose a way through</h2>
              <p className="text">
                Every line is something that one part does for another. When it breaks, that is where the trouble
                travels.
              </p>
            </div>
          )}
        </div>
        <Picture
          key={cast?.join() ?? 'all'}
          className="bigmap mt-2"
          spec={spec}
          view={{
            boxes: Object.entries(MAP)
              .filter(([id]) => !cast || cast.includes(id))
              .map(([id, p]) => ({
                id,
                name: p.name,
                out: p.out,
                dim: on.size > 0 && !on.has(id),
                hot: id === sel || step?.[0].split('>').includes(id),
                press: () => {
                  setTrip(null);
                  pick((was) => (was === id ? null : id));
                },
              })),
            go: sel ? near.map((l) => [wire(l), '']) : step ? [[step[0], '']] : [],
            count: false,
          }}
        />
        {small && J && (
          <Button variant="outline" className="justify-self-start" onClick={() => setAll(!all)}>
            {all ? 'Only the parts on this way' : `Show all ${Object.keys(MAP).length} parts`}
          </Button>
        )}
        <p className="mt-4">
          <ButtonLink
            variant="outline"
            href="#request"
            className="h-auto min-h-(--control-height) whitespace-normal py-1.5"
          >
            Follow one real request, millisecond by millisecond
          </ButtonLink>
        </p>
      </div>
    </Band>
  );
}
