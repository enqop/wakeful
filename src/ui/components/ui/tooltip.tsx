"use client";

import { Tooltip as Base } from "@base-ui/react/tooltip";
import type * as React from "react";
import { cn } from "../lib/cn";
import { usePortalContainer } from "../lib/portal";
import { Kbd } from "./kbd";

export interface TooltipProps {
  /** A few words. No links or buttons: people can't reach them. */
  label: React.ReactNode;
  /** The control being explained. It has to be focusable and accept a ref. */
  children: React.ReactElement;
  /** A keyboard shortcut to show after the label, such as `"mod+k"`. */
  shortcut?: string;
  /** @default "top" */
  side?: "top" | "right" | "bottom" | "left";
  /** Milliseconds before it opens. @default 400 */
  delay?: number;
  className?: string;
}

/**
 * Names a control when someone hovers or focuses it.
 *
 * **Use** to add a shortcut or a few words to a control that already has a name.
 *
 * **Avoid** it for anything people need in order to go on: touch screens don't show it. Put
 * that text on the page, or use `Popover`. `IconButton` already has one.
 */
export function Tooltip({ label, children, shortcut, side = "top", delay = 400, className }: TooltipProps) {
  const container = usePortalContainer();
  return (
    <Base.Root>
      <Base.Trigger render={children} delay={delay} />
      <Base.Portal container={container}>
        <Base.Positioner side={side} sideOffset={8} className="z-60">
          <Base.Popup
            className={cn(
              "type-caption flex max-w-64 origin-(--transform-origin) items-center gap-2 rounded-sm bg-foreground px-2.5 py-1.5 text-background transition-[opacity,scale] duration-(--duration-fast) data-ending-style:opacity-0 data-instant:duration-0 data-starting-style:scale-95 data-starting-style:opacity-0",
              className,
            )}
          >
            {label}
            {shortcut && <Kbd keys={shortcut} className="border-background/40 bg-transparent text-inherit" />}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
