// The neighbours of some parts: what comes in on the left, what goes out on the right.

import { useState } from 'react';
import { around, type Link, MAP, wire } from './content';
import { cn } from './design';
import { Picture } from './ui';

export const sentence = ([a, b, verb]: Link) => {
  const x = `${MAP[a].the || MAP[a].name} ${verb} ${MAP[b].the || MAP[b].name}`;
  return x[0].toUpperCase() + x.slice(1);
};

function layout(ids: string[]) {
  const links = around(ids).slice(0, 9);
  const me = ids.filter((id) => links.some((l) => l[0] === id || l[1] === id));
  const left = [...new Set(links.filter((l) => !me.includes(l[0])).map((l) => l[0]))];
  const right = [...new Set(links.filter((l) => !me.includes(l[1])).map((l) => l[1]))].filter((x) => !left.includes(x));
  const rows = Math.max(left.length, right.length, me.length);
  const at: Record<string, [number, number]> = {};
  const put = (xs: string[], c: number) =>
    xs.forEach((id, i) => {
      at[id] = [c, Math.round(((i + 0.5) * rows) / xs.length - 0.5)];
    });
  put(left, 0);
  put(me, left.length ? 1 : 0);
  put(right, left.length ? 2 : 1);
  // On a phone: who comes first on top, then this lesson's part, then the rest.
  const tall: Record<string, [number, number]> = {};
  let row = 0;
  for (const xs of [left, me, right]) {
    xs.forEach((id, i) => {
      tall[id] = [i % 2, row + (i >> 1)];
    });
    row += Math.ceil(xs.length / 2);
  }
  return { links, at, spec: { at, tall, wires: links.map(wire), min: 150, quiet: true } };
}

export function Corner({ ids }: { ids: string[] }) {
  const [{ links, at, spec }] = useState(() => layout(ids));
  const [i, show] = useState(0);
  const l = links[i];
  return (
    <div className="corner two [--left:7fr] [--right:5fr]">
      <Picture
        spec={spec}
        view={{
          boxes: Object.keys(at).map((id) => ({
            id,
            name: MAP[id].name,
            out: MAP[id].out,
            hot: !!l && (l[0] === id || l[1] === id),
            note: MAP[id].lessons.length ? '' : undefined,
          })),
          go: l ? [[wire(l), l[2]]] : [],
        }}
      />
      <div>
        <ul className="hold-list grid gap-1">
          {links.map((x, j) => (
            <li key={wire(x)}>
              {/* livery-allow native-control: a sentence of two lines that lights up a line in the drawing */}
              <button
                type="button"
                aria-pressed={i === j}
                onClick={() => show(j)}
                className={cn('w-full rounded-item px-4 py-2.5 text-start hover:bg-accent', i === j && 'hold')}
              >
                <span className="type-label block">{sentence(x)}</span>
                <span className={cn('type-small block', i !== j && 'text-muted-foreground')}>{x[3]}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-4 ps-4">
          <a className="link" href="#map">
            See the whole map
          </a>
        </p>
      </div>
    </div>
  );
}
