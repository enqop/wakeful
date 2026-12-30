"use client";

import { Check, Copy } from "lucide-react";
import * as React from "react";
import { cn } from "../lib/cn";
import { IconButton } from "./icon-button";

export interface CodeBlockProps extends Omit<React.ComponentProps<"figure">, "children"> {
  code: string;
  /** A file name or a language, shown above the code. */
  title?: string;
  /** Line numbers to mark, counted from 1. */
  highlight?: number[];
  /** Explanations by line number. Each line becomes a button that opens its note below. */
  notes?: Record<number, React.ReactNode>;
  /** @default true when the code has more than one line and a title or notes */
  lineNumbers?: boolean;
  /** Turns one line into elements, for syntax colours. Plain text without it. */
  renderLine?: (line: string, index: number) => React.ReactNode;
}

/**
 * Code to read or to copy, with an optional explanation for each line.
 *
 * **Use** `notes` to teach: a line with a note can be pressed, and says what it is for. Use
 * `highlight` to show what changed.
 *
 * **Avoid** it for a name inside a sentence: write `<code>` there. It doesn't edit code.
 */
export function CodeBlock({
  code,
  title,
  highlight = [],
  notes,
  lineNumbers,
  renderLine,
  className,
  ...props
}: CodeBlockProps) {
  const marked = new Set(highlight);
  const lines = code.replace(/\n$/, "").split("\n");
  const [open, setOpen] = React.useState<number | null>(null);
  const [copied, setCopied] = React.useState(false);
  const noteId = React.useId();
  const numbered = lineNumbers ?? (lines.length > 1 && Boolean(title || notes));

  React.useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = (
    <IconButton
      size="sm"
      label={copied ? "Copied" : "Copy code"}
      icon={copied ? <Check /> : <Copy />}
      onClick={() => navigator.clipboard?.writeText(code).then(() => setCopied(true))}
    />
  );

  return (
    <figure className={cn("surface w-full overflow-clip", className)} {...props}>
      {title && (
        <figcaption className="card-header flex items-center justify-between gap-3 border-separator border-b py-1.5 ps-4 pe-1.5">
          <span className="type-caption truncate font-mono">{title}</span>
          {copy}
        </figcaption>
      )}
      <div className="relative">
        {!title && <div className="absolute end-1.5 top-1.5 z-1 rounded-control bg-card">{copy}</div>}
        <pre
          // biome-ignore lint/a11y/noNoninteractiveTabindex: lets keyboard users scroll
          tabIndex={0}
          className="w-0 min-w-full overflow-x-auto py-3 font-mono text-[0.8125rem] leading-6 -outline-offset-2"
        >
          <code className="block w-max min-w-full">
            {lines.map((line, index) => {
              const number = index + 1;
              const note = notes?.[number];
              const content = (
                <>
                  {numbered && (
                    <span
                      aria-hidden
                      className="me-4 inline-block w-6 shrink-0 select-none text-end text-muted-foreground"
                    >
                      {number}
                    </span>
                  )}
                  <span className={cn(!title && "pe-12")}>
                    {(line && renderLine?.(line, index)) || line || " "}
                  </span>
                </>
              );
              const row = cn("flex w-full px-4 text-start", marked.has(number) && "bg-hold-soft");
              return note ? (
                <button
                  // biome-ignore lint/suspicious/noArrayIndexKey: a line is its position
                  key={index}
                  type="button"
                  aria-expanded={open === number}
                  aria-controls={noteId}
                  onClick={() => setOpen(open === number ? null : number)}
                  className={cn(
                    row,
                    "relative -outline-offset-2 hover:bg-accent",
                    open === number && "bg-hold-soft hover:bg-hold-soft",
                  )}
                >
                  {content}
                  <span
                    aria-hidden
                    className={cn(
                      "sticky end-3 my-auto ms-auto size-2 shrink-0 rounded-full border-2 border-foreground",
                      open === number && "bg-signal",
                    )}
                  />
                </button>
              ) : (
                <span
                  // biome-ignore lint/suspicious/noArrayIndexKey: a line is its position
                  key={index}
                  className={row}
                >
                  {content}
                </span>
              );
            })}
          </code>
        </pre>
      </div>
      {notes && (
        <div
          id={noteId}
          aria-live="polite"
          className="type-small flex min-h-14 items-center gap-3 border-separator border-t px-4 py-3"
        >
          {open !== null ? (
            <p>
              <span className="me-2 font-mono text-muted-foreground">{open}</span>
              {notes[open]}
            </p>
          ) : (
            <p className="text-muted-foreground">Press a line with a dot to see what it is for.</p>
          )}
        </div>
      )}
    </figure>
  );
}
