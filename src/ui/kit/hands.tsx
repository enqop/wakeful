// A small task list next to a terminal and a running system. Each task ticks
// itself off when the right kind of command has been typed.

import { CircleCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { fill, untilPaged } from '../../content/desk.js';
import { TOGETHER } from '../../content/path/8-on-call.js';
import { Board } from '../draw/board.js';
import { frame } from '../draw/frame.js';
import { Live } from '../draw/live.js';
import { Terminal } from '../draw/terminal.js';
import type { Hands as Task, World } from './content';
import { Button, cn } from './design';
import { Mount, type Running, useNewest, useThing, Wall } from './ui';
import { rich } from './words';

/** Names that only exist while it runs. */
const real = (w: World, cmd: string): string =>
  fill(w, cmd).replace('<name>', () => w.pods.filter((p: World) => p.app === 'web').at(-1)?.name || 'none');

function ready(H: Task) {
  const live = new Live(H.together ? TOGETHER : H.scn || {}, { speed: 1 } as object) as unknown as Running;
  if (H.together) untilPaged(live.w, { scn: TOGETHER });
  else if (H.warm) live.step(H.warm);
  live.f = frame(live.w) as unknown as Running['f'];
  return live;
}

export function Hands({ of: H }: { of: Task }) {
  const [live] = useState(() => ready(H));
  const [k, setK] = useState(0);
  const typed = useNewest((line: string) => {
    if (H.tasks[k]?.ok.test(line)) setK(k + 1);
  });
  const board = useThing(
    () =>
      new Board({
        focus: H.focus,
        gauges: false,
        machines: true,
        change: (H.focus || []).some((f) => ['git', 'argo', 'terraform'].includes(f)),
      } as object),
  );
  const [term] = useState(
    () =>
      new Terminal({
        world: () => live.w,
        act: (acts: Record<string, unknown>[], line: string) => live.act(acts, line),
        typed,
        hello: 'Type the command, or press “Type it for me”. help shows what else there is.',
      }),
  );
  // It only runs while it can be seen.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    live.onframe = (f) => board.update(f);
    board.update(live.f);
    const see = new IntersectionObserver(([e]) => (e.isIntersecting ? live.play() : live.stop()));
    if (box.current) see.observe(box.current);
    return () => {
      see.disconnect();
      live.stop();
    };
  }, [live, board]);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (k) list.current?.children[Math.min(k, H.tasks.length)]?.scrollIntoView({ block: 'nearest' });
  }, [k, H]);
  return (
    <div ref={box} className="handsbox" data-ready="1">
      <div className="handsgrid">
        <ol ref={list} className="tasks grid content-start gap-1">
          {H.tasks.map((t, i) => (
            <li
              key={t.say}
              data-s={i < k ? 'done' : i === k ? 'now' : undefined}
              className={cn(
                'flex gap-3 rounded-surface px-3 py-2.5',
                i > k && 'text-muted-foreground',
                i === k && 'bg-card',
              )}
            >
              {i < k ? (
                <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" aria-label="Done:" />
              ) : (
                <span className="type-label w-5 shrink-0 pt-0.5 text-center">{i + 1}</span>
              )}
              <div className="grid flex-1 gap-2">
                <span className={cn(i === k && 'font-semibold')}>{rich(t.say)}</span>
                {i <= k && <code className="todo-cmd justify-self-start">{real(live.w, t.cmd)}</code>}
                {i === k && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="justify-self-start"
                    onClick={() => term.run(real(live.w, t.cmd))}
                  >
                    Type it for me
                  </Button>
                )}
                {i < k && <p className="text-muted-foreground">{rich(t.then)}</p>}
              </div>
            </li>
          ))}
          {k >= H.tasks.length && (
            <li className="mt-2 flex gap-3 rounded-surface border border-success px-3 py-3" role="status">
              <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" />
              <span>{rich(H.end || 'Done. Stay a little and try commands of your own: `help` lists them.')}</span>
            </li>
          )}
        </ol>
        <Mount node={term.root} />
      </div>
      <Wall className="handsboard">
        <Mount node={board.root} />
      </Wall>
    </div>
  );
}
