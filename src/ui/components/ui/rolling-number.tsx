import type * as React from "react";
import { cn } from "../lib/cn";

export interface RollingNumberProps extends Omit<React.ComponentProps<"span">, "children"> {
  /** A number, or one that is already written: `"18,240"`. */
  value: number | string;
  /** How a number is written. @default the reader's own way: 18,240 or 18.240 */
  format?: (value: number) => string;
}

/**
 * A number whose digits roll to their new place when it changes.
 *
 * **Use** for one number that changes while someone looks at it: a counter, a total, a result.
 * `Stat` and `Dial` have it built in.
 *
 * **Avoid** it in tables and in text, and for numbers that change more than once a second. A
 * page where everything rolls can't be read.
 */
export function RollingNumber({ value, format, className, ...props }: RollingNumberProps) {
  const text = typeof value === "string" ? value : (format?.(value) ?? value.toLocaleString("en-US"));
  const characters = [...text];
  return (
    <span className={cn("roll", className)} {...props}>
      <span className="sr-only">{text}</span>
      {characters.map((character, index) => {
        // Counted from the end, so the ones stay the ones when a digit is added in front.
        const key = characters.length - index;
        return /\d/.test(character) ? (
          <span
            key={key}
            aria-hidden
            className="roll-digit"
            style={{ "--digit": character } as React.CSSProperties}
          >
            <span>{character}</span>
          </span>
        ) : (
          <span key={`${key}${character}`} aria-hidden>
            {character}
          </span>
        );
      })}
    </span>
  );
}
