import type * as React from "react";
import { cn } from "../lib/cn";

export interface SpinnerProps extends React.ComponentProps<"svg"> {
  /** What is happening, for screen readers. Pass `null` when text beside it already says so. */
  label?: string | null;
}

/**
 * A dot travelling between two stems. It takes the size and colour of the text around it.
 *
 * **Use** for a wait of one to ten seconds with no known length.
 *
 * **Avoid** it when you know how far along the work is (use `Progress`), when you know what
 * the result will look like (use `Skeleton`), and inside `Button` (use its `loading` prop).
 */
export function Spinner({ label = "Loading", className, ...props }: SpinnerProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={cn("inline-block size-[1.25em] shrink-0", className)}
      role={label ? "status" : undefined}
      aria-label={label ?? undefined}
      aria-hidden={label ? undefined : true}
      {...props}
    >
      <rect x="1" y="4" width="2.5" height="16" rx="0.5" opacity="0.55" />
      <rect x="20.5" y="4" width="2.5" height="16" rx="0.5" opacity="0.55" />
      <circle className="spinner-dot" cx="12" cy="12" r="4" />
    </svg>
  );
}
