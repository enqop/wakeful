import { cva } from "class-variance-authority";
import type * as React from "react";
import { cn } from "../lib/cn";

export type Tone = "neutral" | "signal" | "success" | "warning" | "info" | "destructive";

const badge = cva(
  "type-caption inline-flex h-6 w-fit shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[min(var(--control-radius),0.4375rem)] px-2 font-medium [&_svg]:size-3.5",
  {
    variants: {
      tone: {
        neutral: "bg-muted text-foreground",
        signal: "bg-signal text-signal-foreground",
        success: "bg-success-soft text-success-text",
        warning: "bg-warning-soft text-warning-text",
        info: "bg-info-soft text-info-text",
        destructive: "bg-destructive-soft text-destructive-text",
      },
    },
  },
);

const dot: Record<Tone, string> = {
  neutral: "bg-muted-foreground",
  signal: "bg-signal-foreground",
  success: "bg-success",
  warning: "bg-warning",
  info: "bg-info",
  destructive: "bg-destructive",
};

export interface BadgeProps extends React.ComponentProps<"span"> {
  /** What the status means, not which colour it should be. @default "neutral" */
  tone?: Tone;
  /** Puts a round mark before the text. Use it for states that change by themselves. */
  dot?: boolean;
}

/**
 * A short status or category beside the thing it describes.
 *
 * **Use** one or two words, and the same word for the same state everywhere. Keep `signal` for
 * what is live or current, one per view.
 *
 * **Avoid** it as a button or a decoration. If every row has the same badge, remove it.
 */
export function Badge({ tone = "neutral", dot: showDot, className, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badge({ tone }), className)} {...props}>
      {showDot && <span aria-hidden className={cn("size-1.5 rounded-full", dot[tone])} />}
      {children}
    </span>
  );
}
