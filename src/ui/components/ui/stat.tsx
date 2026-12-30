import { ArrowDown, ArrowUp } from "lucide-react";
import type * as React from "react";
import { cn } from "../lib/cn";
import { RollingNumber } from "./rolling-number";

export interface StatProps extends Omit<React.ComponentProps<"div">, "children"> {
  /** What is measured: "Requests per second". */
  label: React.ReactNode;
  value: React.ReactNode;
  /** Set smaller, right after the value: "ms", "%". */
  unit?: React.ReactNode;
  /** The change against the period named in `note`: `"+12%"` or `"-3"`. The sign picks the arrow. */
  change?: string;
  /** Whether that change is good news. More errors is `bad`, more visitors is `good`. */
  trend?: "good" | "bad" | "neutral";
  /** What the number is compared with, or what it covers. */
  note?: React.ReactNode;
  /** A `Sparkline` or a `Meter` under the number. */
  chart?: React.ReactNode;
}

/**
 * One number that matters, with its name and its direction.
 *
 * **Use** two to four side by side, for the numbers someone opens this page to check. Always
 * say what the change is compared with.
 *
 * **Avoid** it for numbers nobody acts on. Put those in a `Table` or a `DescriptionList`.
 */
export function Stat({
  label,
  value,
  unit,
  change,
  trend = "neutral",
  note,
  chart,
  className,
  ...props
}: StatProps) {
  const down = change?.trim().startsWith("-") || change?.trim().startsWith("−");
  const Arrow = down ? ArrowDown : ArrowUp;
  return (
    <div className={cn("flex min-w-0 flex-col", className)} {...props}>
      <span className="type-small text-muted-foreground">{label}</span>
      <span className="type-figure mt-2 whitespace-nowrap">
        {typeof value === "string" || typeof value === "number" ? <RollingNumber value={value} /> : value}
        {unit && <span className="ms-1 text-[0.5em] tracking-normal text-muted-foreground">{unit}</span>}
      </span>
      {(change || note) && (
        <span className="type-caption mt-2.5 flex flex-wrap items-center gap-x-1.5 text-muted-foreground">
          {change && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 font-medium text-foreground",
                trend === "good" && "text-success-text",
                trend === "bad" && "text-destructive-text",
              )}
            >
              <Arrow aria-hidden className="size-3.5" />
              <span className="sr-only">{down ? "down " : "up "}</span>
              {change.trim().replace(/^[+\-−]/, "")}
            </span>
          )}
          {note}
        </span>
      )}
      {chart && <div className="mt-4">{chart}</div>}
    </div>
  );
}
