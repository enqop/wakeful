// What you predicted, how sure you were, and what is due for another look.

import { useState } from 'react';
import { firsts as firstTries, overconfidence } from '../../content/book.js';
import { EXPERIMENTS, experiment, INCIDENTS, incident, LESSONS, lesson, question } from '../kit/content';
import {
  ActionButton,
  AlertDialog,
  AlertDialogContent,
  AlertDialogTrigger,
  Badge,
  Button,
  ButtonLink,
  Empty,
  Field,
  Stat,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
  toast,
} from '../kit/design';
import { Answers, Band, copy, Lead, Opening, Row, useBook } from '../kit/ui';
import { rich } from '../kit/words';
import * as store from '../store.js';

const day = (t: number) => new Date(t).toLocaleDateString('en', { day: 'numeric', month: 'short' });
type Cal = { conf: number; n: number; right: number }[];

function Dial({ of: cal }: { of: Cal }) {
  const S = 300;
  const P = 38;
  const X = (v: number) => P + (v / 100) * (S - P - 10);
  const Y = (v: number) => S - P - (v / 100) * (S - P - 34);
  const said = cal.map((c) => `When ${c.conf}% sure, right ${c.right} of ${c.n} times`).join('. ');
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="cal" role="img" aria-label={said || 'No predictions yet'}>
      {[0, 25, 50, 75, 100].map((v) => (
        <g key={v}>
          <line className="gr" x1={X(v)} x2={X(v)} y1={Y(0)} y2={Y(100)} />
          <line className="gr" x1={X(0)} x2={X(100)} y1={Y(v)} y2={Y(v)} />
          <text className="ax" x={X(v)} y={S - 18} textAnchor="middle">
            {v}
          </text>
          <text className="ax" x={P - 7} y={Y(v) + 4} textAnchor="end">
            {v}
          </text>
        </g>
      ))}
      <line className="ideal" x1={X(0)} y1={Y(0)} x2={X(100)} y2={Y(100)} />
      <text className="ax" x={X(50)} y={S - 2} textAnchor="middle">
        how sure you were, %
      </text>
      <text className="ax" x={4} y={12}>
        how often you were right, %
      </text>
      {cal.map((c) => {
        const y = Y((c.right / c.n) * 100);
        return (
          <g key={c.conf}>
            <line className="gap" x1={X(c.conf)} x2={X(c.conf)} y1={Y(c.conf)} y2={y} />
            <circle className="pt" cx={X(c.conf)} cy={y} r={Math.min(15, 6 + c.n)} />
            <text className="ptn" x={X(c.conf)} y={y + 4.5} textAnchor="middle">
              {c.n}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** The question behind an entry: from an experiment, a lesson or a stage. */
function questionOf(id: string, step: number) {
  const e = experiment(id);
  return e
    ? { q: e.quiz.q, options: e.quiz.options, answer: e.quiz.answer, why: () => e.quiz.why, title: e.title, hash: id }
    : question(id, step);
}

function Due({ id, step }: { id: string; step: number }) {
  const [q] = useState(() => questionOf(id, step)); // answering changes the step, and with it the next question
  const [picked, pick] = useState<number | null>(null);
  if (!q) return null;
  return (
    <div className="grid content-start gap-3">
      <p className="type-lead">{rich(q.q)}</p>
      <Answers
        label={q.q}
        options={q.options}
        picked={picked}
        right={picked === null ? undefined : q.answer}
        onPick={(k) => {
          pick(k);
          store.answered(id, k === q.answer);
        }}
      />
      {picked !== null && <p role="status">{rich(q.why(picked))}</p>}
      <p className="type-small">
        <a className="link" href={`#${q.hash}`}>
          {q.title}
        </a>
      </p>
    </div>
  );
}

export function LogbookPage() {
  const b = useBook();
  const [due] = useState(() =>
    (store.due() as string[])
      .filter((id) => questionOf(id, b.quiz[id].step))
      .map((id) => [id, b.quiz[id].step] as const),
  );
  const [paste, setPaste] = useState('');
  const [wrong, setWrong] = useState('');
  const cal = store.calibration() as Cal;
  const firsts = (firstTries(b as never) as typeof b.preds).filter((p) => experiment(p.id));
  const right = firsts.filter((p) => p.right).length;
  const taught = LESSONS.filter((l) => b.quiz[`learn-${l.id}`]);
  const said = Object.entries(b.said || {}).filter(([id]) => lesson(id));
  const n = cal.reduce((s, c) => s + c.n, 0);
  const closed = new Set(b.incidents.filter((x) => x.healed).map((x) => x.id)).size;
  const over = overconfidence(cal as never) as number | null;
  const rows = [
    ...taught.map((l) => {
      const q = b.quiz[`learn-${l.id}`];
      return {
        at: q.at,
        href: `#learn-${l.id}`,
        name: l.title,
        sure: '',
        ok: q.right,
        how: q.right ? 'Learned' : 'Coming back soon',
      };
    }),
    ...firsts.map((p) => ({
      at: p.at,
      href: `#${p.id}`,
      name: experiment(p.id)?.title,
      sure: `${p.conf}%`,
      ok: p.right,
      how: p.right ? 'You called it' : 'It surprised you',
    })),
    ...b.incidents
      .filter((x) => incident(x.id))
      .map((x) => ({
        at: x.at,
        href: `#incident-${x.id}`,
        name: incident(x.id)?.title,
        sure: x.conf ? `${x.conf}%` : 'did not say',
        ok: x.healed,
        how: `${x.healed ? `Over in ${Math.floor(x.secs / 60)}:${String(x.secs % 60).padStart(2, '0')}` : 'Not solved'}${x.conf ? (x.named ? ', named the cause' : ', named something else') : ''}`,
      })),
  ].sort((p, q) => q.at - p.at);
  return (
    <>
      <Opening title="Logbook">
        {rows.length ? (
          <div className="surface grid grid-cols-2 gap-x-8 gap-y-6 px-5 py-5 md:grid-cols-4">
            <Stat label="Lessons" value={taught.length} unit={`of ${LESSONS.length}`} />
            <Stat label="Experiments" value={firsts.length} unit={`of ${EXPERIMENTS.length}`} />
            <Stat label="Called on the first try" value={right} unit={`of ${firsts.length}`} />
            <Stat label="Incidents closed" value={closed} unit={`of ${INCIDENTS.length}`} />
          </div>
        ) : (
          <Lead>Every prediction you make is written down here, with how sure you were. It fills up as you go.</Lead>
        )}
      </Opening>
      {due.length > 0 && (
        <Band tone="desk">
          <h2 className="type-title">
            {due.length === 1 ? 'One question is due again' : `${due.length} questions are due again`}
          </h2>
          <p className="text mt-3 mb-7">
            You answered these a while ago. Answering from memory, just as it starts to fade, is what makes it stay.
          </p>
          <div className="dues grid grid-cols-1 gap-x-10 gap-y-9 lg:grid-cols-2">
            {due.slice(0, 4).map(([id, step]) => (
              <Due key={id} id={id} step={step} />
            ))}
          </div>
        </Band>
      )}
      <Band>
        <div className="two items-center [--left:6fr] [--right:5fr]">
          <div className="grid gap-4">
            <h2 className="type-title">Do you know what you know?</h2>
            <p className="text">
              {over === null
                ? 'After about five predictions, this shows whether you know what you know.'
                : over > 0.12
                  ? 'You are surer than you should be. In an incident, that is what makes people restart the wrong thing.'
                  : over < -0.12
                    ? 'You know more than you give yourself credit for. Say it aloud sooner.'
                    : 'When you say you are sure, you can be believed. That is rarer than knowing the answers.'}
            </p>
            <p className="type-small max-w-[60ch] text-muted-foreground">
              On the diagonal, 75% sure means right three times in four. Below it you were too sure, above it too
              modest. The number in each dot is how many predictions it stands for{n ? '' : '. There are none yet'}.
            </p>
          </div>
          <div className="paper">
            <Dial of={cal} />
          </div>
        </div>
      </Band>
      {said.length > 0 && (
        <Band>
          <h2 className="type-title">In your own words</h2>
          <p className="text mt-3 mb-6 text-muted-foreground">
            Read an old one before you look at the lesson again. What would you say differently today?
          </p>
          <div className="grid grid-cols-1 gap-x-10 gap-y-7 lg:grid-cols-2">
            {said
              .sort((p, q) => q[1].at - p[1].at)
              .map(([id, x]) => (
                <blockquote key={id} className="border-input border-s-4 ps-4">
                  <p className="text">{x.text}</p>
                  <footer className="type-small mt-1 text-muted-foreground">
                    {day(x.at)},{' '}
                    <a className="link" href={`#learn-${id}`}>
                      {lesson(id)?.title}
                    </a>
                  </footer>
                </blockquote>
              ))}
          </div>
        </Band>
      )}
      <Band className="log">
        <h2 className="type-title mb-5">Everything so far</h2>
        {rows.length ? (
          <Table label="Everything so far">
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>What</TableHead>
                <TableHead>How sure</TableHead>
                <TableHead>Result</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={`${r.at}${r.href}`}>
                  <TableCell className="whitespace-nowrap">{day(r.at)}</TableCell>
                  <TableCell className="min-w-44">
                    <a className="link" href={r.href}>
                      {r.name}
                    </a>
                  </TableCell>
                  <TableCell>{r.sure}</TableCell>
                  <TableCell>
                    <Badge tone={r.ok ? 'success' : 'neutral'}>{r.how}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty
            title="Nothing here yet"
            description="Lessons, predictions and incidents show up here as you go."
            action={<ButtonLink href="#learn">Begin with the first lesson</ButtonLink>}
          />
        )}
      </Band>
      <Band tone="desk">
        <div className="grid max-w-3xl gap-5">
          <h2 className="type-title">It is yours</h2>
          <p className="text">
            The logbook stays in this browser. Copy it to move it to another one, or run OutageMedic with{' '}
            <code>npm start</code> and it is also saved in <code>.outagemedic/logbook.json</code>, where Claude Code can
            read it.
          </p>
          <Row>
            <ActionButton
              variant="outline"
              onAction={() => copy(JSON.stringify(store.get()))}
              done="Copied"
              failed="Copying is blocked here"
            >
              Copy my logbook
            </ActionButton>
            <AlertDialog>
              <AlertDialogTrigger render={<Button variant="ghost">Erase it</Button>} />
              <AlertDialogContent
                title="Erase the logbook?"
                description="Every prediction, answer and incident in this browser goes. There is no way back."
                action="Erase the logbook"
                onAction={() => {
                  store.wipe();
                  toast('The logbook is empty');
                }}
              />
            </AlertDialog>
          </Row>
          <Field label="A logbook from somewhere else" error={wrong || undefined}>
            <Textarea
              rows={3}
              placeholder="Paste a logbook here"
              value={paste}
              onChange={(e) => {
                setPaste(e.target.value);
                setWrong('');
              }}
            />
          </Field>
          <Button
            className="justify-self-start"
            variant="outline"
            onClick={() => {
              try {
                store.take(paste);
                setPaste('');
                toast.success('Added to your logbook');
              } catch {
                setWrong('That does not look like an OutageMedic logbook.');
              }
            }}
          >
            Add it to mine
          </Button>
        </div>
      </Band>
    </>
  );
}
