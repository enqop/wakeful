// Text from the lessons. It knows two marks, **strong** and `code`, and it explains
// a word of the trade the first time it comes up on a page.

import { createContext, Fragment, type ReactNode, useContext, useId, useState } from 'react';
import { lesson, SPELLINGS, WORDS } from './content';
import { Term } from './design';

/** **strong** and `code`, nothing else. */
export const rich = (text: string, plain: (s: string, i: number) => ReactNode = (s) => s): ReactNode[] =>
  text
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
    .map((x, i) =>
      x.startsWith('**') ? (
        <strong key={i}>{x.slice(2, -2)}</strong>
      ) : x.startsWith('`') ? (
        <code key={i}>{x.slice(1, -1)}</code>
      ) : (
        <Fragment key={i}>{plain(x, i)}</Fragment>
      ),
    );
export const bare = (text: string) => text.replace(/\*\*|`/g, '');

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const BY = new Map(SPELLINGS.map(([s, k]) => [s.toLowerCase(), k]));
const RE = new RegExp(`(?<![\\w-])(${SPELLINGS.map(([s]) => esc(s)).join('|')})(?![\\w-])`, 'gi');

// Who explains which word. The first text on the page that has it keeps it.
const Taken = createContext<Map<string, string>>(new Map());
const EVERYBODY_KNOWS = ['server', 'request', 'response'];

export function Words({ known = [], children }: { known?: string[]; children: ReactNode }) {
  const [taken] = useState(() => new Map([...EVERYBODY_KNOWS, ...known].map((k) => [k, ''])));
  return <Taken value={taken}>{children}</Taken>;
}

function Word({ id, children }: { id: string; children: string }) {
  const [name, what, from] = WORDS[id];
  const L = lesson(from);
  return (
    <Term
      name={name}
      definition={
        <>
          <span className="block text-foreground">{rich(what)}</span>
          {L && (
            <a className="link mt-1.5 inline-block" href={`#learn-${from}`}>
              Lesson: {L.name}
            </a>
          )}
        </>
      }
    >
      {children}
    </Term>
  );
}

/** Text in which words of the trade can be pressed. */
export function Say({ children: text }: { children: string }) {
  const taken = useContext(Taken);
  const me = useId();
  const mark = (s: string, part: number) => {
    const out: ReactNode[] = [];
    let i = 0;
    for (const m of s.matchAll(RE)) {
      const key = BY.get(m[0].toLowerCase());
      if (!key) continue;
      const spot = `${me}/${part}/${m.index}`;
      if ((taken.get(key) ?? spot) !== spot) continue;
      // An abbreviation in small letters is an ordinary word.
      if (/^[A-Z]{2,}$/.test(WORDS[key][0]) && m[0] !== m[0].toUpperCase()) continue;
      taken.set(key, spot);
      const end = m.index + m[0].length;
      // A comma or a full stop stays on the line of its word.
      const stop = s.slice(end).match(/^[.,:;!?)’]+/)?.[0] ?? '';
      const word = (
        <Word key={m.index} id={key}>
          {m[0]}
        </Word>
      );
      out.push(
        s.slice(i, m.index),
        stop ? (
          <span key={m.index} className="whitespace-nowrap">
            {word}
            {stop}
          </span>
        ) : (
          word
        ),
      );
      i = end + stop.length;
    }
    return out.length ? [...out, s.slice(i)] : s;
  };
  return rich(text, mark);
}

/** Words and what they mean, one below the other. */
export function WordList({ ids, columns, lessons }: { ids: string[]; columns?: boolean; lessons?: boolean }) {
  return (
    <dl className={columns ? 'gap-11 [columns:3_18rem]' : undefined}>
      {ids.map((k) => {
        const [name, what, from] = WORDS[k];
        const L = lessons ? lesson(from) : undefined;
        return (
          <div key={k} className="break-inside-avoid border-separator border-b py-2.5">
            <dt className="type-label">{name}</dt>
            <dd className="type-body">
              {rich(what)}{' '}
              {L && (
                <a className="link" href={`#learn-${from}`}>
                  {L.name}
                </a>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
