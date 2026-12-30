import type * as React from "react";
import { cn } from "../lib/cn";

export interface EmptyProps extends Omit<React.ComponentProps<"div">, "title"> {
  /** What will be here: "No deploys yet". */
  title: React.ReactNode;
  /** How to get the first one, or why nothing matched. */
  description?: React.ReactNode;
  icon?: React.ReactNode;
  /** The button or link that fills this space. */
  action?: React.ReactNode;
}

/**
 * What a list or a page shows when it has nothing in it.
 *
 * **Use** to say what belongs here and to offer the first step. For a search without results,
 * say what was searched for and offer to clear it.
 */
export function Empty({ title, description, icon, action, className, ...props }: EmptyProps) {
  return (
    <div
      className={cn("flex flex-col items-center px-6 py-14 text-center text-balance", className)}
      {...props}
    >
      {icon && (
        <div aria-hidden className="mb-5 text-muted-foreground [&_svg]:size-7 [&_svg]:stroke-[1.5]">
          {icon}
        </div>
      )}
      <p className="type-subheading">{title}</p>
      {description && <p className="type-small mt-1.5 max-w-[42ch] text-muted-foreground">{description}</p>}
      {action && <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}
