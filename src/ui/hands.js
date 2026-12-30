// A small task list next to a terminal and a running system. Each task ticks
// itself off when the right kind of command has been typed.

import { h, fill, md, attr, icon } from './dom.js';
import { Board } from './board.js';
import { Terminal } from './terminal.js';
import { Live } from './live.js';
import { frame } from './frame.js';
import { TOGETHER } from '../content/path/8-on-call.js';
import { fill as filled, untilPaged } from '../content/desk.js';

/** Names that only exist while it runs. */
export const real = (w, cmd) =>
  filled(w, cmd).replace('<name>', () => w.pods.filter((p) => p.app === 'web').at(-1)?.name || 'none');

export function ready(H) {
  const live = new Live(H.together ? TOGETHER : H.scn || {}, { speed: 1 });
  if (H.together) untilPaged(live.w, { scn: TOGETHER });
  else if (H.warm) live.step(H.warm);
  live.f = frame(live.w);
  return live;
}

export function hands(H) {
  const live = ready(H);
  const focus = H.focus || [];
  const board = new Board({
    focus: H.focus,
    gauges: false,
    machines: true,
    change: focus.some((f) => ['git', 'argo', 'terraform'].includes(f)),
  });
  let k = 0;
  const list = h('ol.tasks');
  const end = h('p.tasksend', { hidden: true, role: 'status' });
  const term = new Terminal({
    world: () => live.w,
    act: (acts, line) => live.act(acts, line),
    typed: (line) => {
      if (!H.tasks[k]?.ok.test(line)) return;
      k++;
      draw();
      if (k === H.tasks.length) {
        end.hidden = false;
        fill(
          end,
          icon('tick'),
          ' ',
          md(H.end || 'Done. Stay a little and try commands of your own: `help` lists them.'),
        );
      }
      (end.hidden ? list.children[k] : end).scrollIntoView({ block: 'nearest' });
    },
    hello: 'Type the command, or press “Type it for me”. help shows what else there is.',
  });
  const draw = () =>
    fill(
      list,
      H.tasks.map((t, i) =>
        h(
          'li',
          { 'data-s': i < k ? 'done' : i === k ? 'now' : null },
          h('span.todo', md(t.say)),
          i <= k
            ? h(
                'div.cmd1',
                h('code', real(live.w, t.cmd)),
                i === k
                  ? h(
                      'button.btn.line.small',
                      { type: 'button', onclick: () => term.run(real(live.w, t.cmd)) },
                      'Type it for me',
                    )
                  : null,
              )
            : null,
          i < k ? h('p', md(t.then)) : null,
        ),
      ),
    );
  live.onframe = (f) => board.update(f);
  board.update(live.f);
  draw();
  // It only runs while it can be seen.
  const el = h(
    'div.handsbox',
    h('div.handsgrid', h('div', list, end), term.root),
    h('div.wall.handsboard', board.root),
  );
  const see = new IntersectionObserver(([e]) => (e.isIntersecting ? live.play() : live.stop()));
  see.observe(el);
  attr(el, 'data-ready', '1');
  return {
    el,
    destroy() {
      see.disconnect();
      live.stop();
      board.destroy();
    },
  };
}
