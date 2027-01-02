// One lesson: the problem, the idea, a picture to play with, the real file, the
// terminal, and at the end whether it stuck.

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { type Lesson, partsOf, type Stage, stageOf, WORDS } from '../kit/content';
import { LESSONS, lesson } from '../kit/course';
import { Corner } from '../kit/corner';
import { Accordion, Button, ButtonLink, Checkbox, CodeBlock, cn, Field, Textarea } from '../kit/design';
import { Figure } from '../kit/figure';
import { Spot, Workbench } from '../kit/file';
import { Hands } from '../kit/hands';
import { Questions } from '../kit/questions';
import { Band, calm, Lead, Onward, Out, Row } from '../kit/ui';
import { rich, Say, WordList, Words } from '../kit/words';
import * as store from '../store.js';

type Said = { text: string; before?: string; had?: string[] } | undefined;
function InYourWords({ of: L }: { of: Lesson }) {
  const E = L.explain as NonNullable<Lesson['explain']>;
  const [was] = useState(() => store.said(L.id) as Said);
  const [text, setText] = useState(() => (store.draft(L.id) as string | null) ?? was?.text ?? '');
  const [kept, keep] = useState(was?.text ?? '');
  const [had, setHad] = useState<string[]>(was?.had ?? []);
  const short = text.trim().length < 20;
  const save = (words: string, points: string[]) => {
    store.jot(L.id, null);
    keep(words);
    setHad(points);
    store.tell(L.id, words, points);
  };
  const mark = (points: string[]) => {
    setHad(points);
    store.tell(L.id, kept, points);
  };
  const left = E.points.length - had.length;
  return (
    <div className="mine grid gap-4">
      <h2 className="type-title">In your own words</h2>
      <Lead>{rich(E.q)}</Lead>
      <Field label="Your explanation" hideLabel description="It is kept in your logbook, only in this browser.">
        <Textarea
          rows={5}
          placeholder="Write as if you were talking to a friend."
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            store.jot(L.id, e.target.value.trim() === kept ? null : e.target.value);
          }}
        />
      </Field>
      <Row>
        <Button
          disabled={short || text.trim() === kept}
          focusableWhenDisabled
          aria-describedby={`why-${L.id}`}
          onClick={() => save(text.trim(), had)}
        >
          {kept ? 'Keep the new version' : 'Keep it and see the points'}
        </Button>
        <span id={`why-${L.id}`} className="type-small text-muted-foreground">
          {kept && text.trim() === kept
            ? 'Kept in your logbook.'
            : short
              ? 'Write a sentence or two first.'
              : 'You compare it yourself. Nobody marks it.'}
        </span>
      </Row>
      <div role="status">
        {kept && (
          <div className="enter grid gap-3">
            <h3 className="type-subheading">Did you mention these?</h3>
            {E.points.map((p) => (
              <Checkbox
                key={p}
                label={rich(p)}
                checked={had.includes(p)}
                onCheckedChange={(yes) => mark(yes ? [...had, p] : had.filter((x) => x !== p))}
              />
            ))}
            <p className="text">
              {left
                ? 'Is something missing? Add it above in your own words. The first version stays in your logbook too.'
                : 'Nothing is missing. You could teach this.'}
            </p>
            <Accordion items={[{ title: 'Show how it could be said', content: rich(E.model) }]} />
          </div>
        )}
      </div>
    </div>
  );
}

export function LessonPage({ id }: { id: string }) {
  const L = lesson(id) as Lesson;
  const S = stageOf(id) as Stage;
  const n = S.lessons.findIndex((x) => x.id === id);
  const [stuck, setStuck] = useState<boolean | null>(null);
  const spots = useRef<Record<string, HTMLElement | null>>({});
  useEffect(() => {
    store.visit(`learn-${id}`);
  }, [id]);

  const top = L.fig || L.inside;
  const picture = useRef<HTMLElement>(null);
  const jump = (el?: HTMLElement | null) => {
    el?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' });
    el?.focus({ preventScroll: true });
  };
  const jumps: string[] = [];
  const part = (label: string | null, tone: 'paper' | 'desk', kind: string, children: ReactNode) => {
    if (label) jumps.push(label);
    return (
      <Band
        key={kind}
        tone={tone}
        tabIndex={-1}
        className={kind}
        ref={(el) => {
          if (label) spots.current[label] = el;
        }}
      >
        {children}
      </Band>
    );
  };
  const benches = L.bench ? [L.bench].flat() : [];
  const mine = partsOf(id);
  const parts: ReactNode[] = [];
  if (L.fig && L.inside)
    parts.push(
      part(
        'How it works',
        'paper',
        'inside',
        <>
          <h2 className="type-title mb-6">{L.inside.title}</h2>
          <Figure of={L.inside} />
        </>,
      ),
    );
  benches.forEach((B, i) =>
    parts.push(
      part(
        i ? null : 'Change the file',
        'paper',
        `benchband b${i}`,
        <>
          <h2 className="type-title mb-3">{B.title}</h2>
          <Lead>
            <Say>{B.lead}</Say>
          </Lead>
          <Workbench of={B} />
        </>,
      ),
    ),
  );
  if (L.spot)
    parts.push(
      part(
        null,
        'paper',
        'spotband',
        <>
          <h2 className="type-title mb-3">Find the mistake</h2>
          <Spot of={L.spot} />
        </>,
      ),
    );
  if (L.hands)
    parts.push(
      part(
        L.hands.together ? 'Do it' : 'Use the terminal',
        'desk',
        'handsband',
        <>
          <h2 className="type-title mb-3">{L.hands.title}</h2>
          <Lead>
            <Say>{L.hands.intro}</Say>
          </Lead>
          <Hands of={L.hands} />
        </>,
      ),
    );
  if (mine.length)
    parts.push(
      part(
        'How it connects',
        'paper',
        'connects',
        <>
          <h2 className="type-title mb-6">How it connects</h2>
          <Corner ids={mine} />
        </>,
      ),
    );
  if (L.mix)
    parts.push(
      part(
        null,
        'paper',
        'mixband',
        <>
          <h2 className="type-title mb-6">Easily mixed up</h2>
          <dl className="grid grid-cols-1 gap-x-12 gap-y-6 md:grid-cols-2">
            {L.mix.map(([q, a]) => (
              <div key={q}>
                <dt className="type-subheading">{rich(q)}</dt>
                <dd className="text mt-1">
                  <Say>{a}</Say>
                </dd>
              </div>
            ))}
          </dl>
        </>,
      ),
    );
  parts.push(
    part(
      'Check yourself',
      'paper',
      'stick',
      <div className={L.explain ? 'two' : 'max-w-3xl'}>
        <div>
          <h2 className="type-title mb-6">Did it stick?</h2>
          <Questions
            list={L.check}
            done={(rights) => {
              store.answered(`learn-${id}`, rights);
              setStuck(rights.every(Boolean));
            }}
          />
          <p role="status" className="text mt-6">
            {stuck === null ? null : stuck ? (
              <>
                <strong>All right. </strong>
                One of these will come back in a few days, just when you begin to forget it.
              </>
            ) : (
              <>
                <strong>Good that you tried. </strong>
                What you missed will come back tomorrow.
              </>
            )}
          </p>
          {stuck === false && (
            <Button variant="outline" className="mt-4" onClick={() => jump(picture.current)}>
              {top ? 'Look at the picture once more' : 'Read the beginning once more'}
            </Button>
          )}
        </div>
        {L.explain && <InYourWords of={L} />}
      </div>,
    ),
  );
  if (L.own)
    parts.push(
      part(
        'On your own computer',
        'desk',
        'ownband',
        <>
          <h2 className="type-title mb-3">On your own computer</h2>
          <p className="text">
            <Say>{L.own.needs}</Say>
          </p>
          <ol className="mt-6 grid max-w-3xl gap-5">
            {L.own.cmds.map(([c, t]) => (
              <li key={c} className="grid gap-2">
                <CodeBlock code={c} />
                <p className="text">
                  <Say>{t}</Say>
                </p>
              </li>
            ))}
          </ol>
        </>,
      ),
    );

  const wide = !L.fig || !!top?.at;
  const like = L.like ? (
    <p className="type-body border-input border-s-4 ps-4">
      <Say>{L.like}</Say>
    </p>
  ) : null;
  // Words from this lesson are listed at the end, and those from the lessons before are known by now.
  const known = [
    ...L.words,
    ...Object.keys(WORDS).filter((k) => WORDS[k][2] === L.id),
    ...LESSONS.slice(0, Math.max(0, LESSONS.indexOf(L) - 6)).flatMap((x) => x.words),
  ];
  return (
    <Words known={known}>
      <Band tone="wall" className="lessontop" data-lesson={id} ref={top ? undefined : picture} tabIndex={-1}>
        <p className="mb-4">
          <a className="link" href="#learn">
            Stage {S.n}: {S.name}
          </a>
          , lesson {n + 1} of {S.lessons.length}
        </p>
        <div className={cn('two', wide ? '[--left:4fr] [--right:8fr]' : '[--left:5fr] [--right:7fr]')}>
          <div className="enter-list grid gap-4">
            <h1 className="type-title">{L.title}</h1>
            <Lead>
              <Say>{L.problem}</Say>
            </Lead>
            {L.is.map((p) => (
              <p key={p} className="text">
                <Say>{p}</Say>
              </p>
            ))}
            {like}
          </div>
          {top && (
            <div ref={(el) => void (picture.current = el)} tabIndex={-1}>
              {!L.fig && <h2 className="type-heading mb-4">{top.title}</h2>}
              <Figure of={top} />
            </div>
          )}
        </div>
        <nav aria-label="In this lesson" className="mt-8 flex flex-wrap gap-2">
          {jumps.map((label) => (
            <Button key={label} size="sm" variant="secondary" onClick={() => jump(spots.current[label])}>
              {label}
            </Button>
          ))}
        </nav>
      </Band>
      {parts}
      <Band className="lastband">
        <h2 className="type-title mb-3">In short</h2>
        <Lead className="mb-9">
          <Say>{L.short}</Say>
        </Lead>
        <div className="two items-end [--left:7fr] [--right:5fr]">
          <div>
            <h2 className="type-heading mb-3">Words from this lesson</h2>
            <WordList ids={L.words} />
          </div>
          <div className="grid gap-5 self-end">
            {L.more && (
              <p className="text">
                Read more: <Out href={L.more[1]}>{L.more[0]}</Out>
              </p>
            )}
            <Row>
              <Onward from={`learn-${id}`} />
              <ButtonLink variant="outline" href="#learn">
                The whole path
              </ButtonLink>
            </Row>
          </div>
        </div>
      </Band>
    </Words>
  );
}
