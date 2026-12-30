"use client";

import { Popover as Base } from "@base-ui/react/popover";
import type * as React from "react";
import { cn } from "../lib/cn";
import { usePortalContainer } from "../lib/portal";
import { popupBox } from "../lib/styles";

export interface TermProps {
  /** The word as it stands in the sentence. */
  children: React.ReactNode;
  /** What it means, in one or two plain sentences. */
  definition: React.ReactNode;
  /** The word on its own, when the sentence bends it: "container" for "containers". */
  name?: string;
  className?: string;
}

/**
 * A word in running text that explains itself when it is pressed.
 *
 * **Use** the first time a word appears that some readers won't know. It works with touch, a
 * mouse and a keyboard.
 *
 * **Avoid** it for text everyone needs in order to go on, and more than once per paragraph.
 */
export function Term({ children, definition, name, className }: TermProps) {
  const container = usePortalContainer();
  return (
    <Base.Root>
      <Base.Trigger
        openOnHover
        delay={250}
        className={cn(
          "inline cursor-help rounded-sm text-inherit underline decoration-2 decoration-dotted decoration-[color-mix(in_oklab,currentColor_55%,transparent)] underline-offset-[0.22em] transition-colors duration-(--duration-fast) hover:decoration-current data-popup-open:bg-signal data-popup-open:text-signal-foreground data-popup-open:no-underline",
          className,
        )}
      >
        {children}
      </Base.Trigger>
      <Base.Portal container={container}>
        <Base.Positioner side="top" sideOffset={8} collisionPadding={12} className="z-60">
          <Base.Popup className={cn(popupBox, "w-72 max-w-(--available-width) px-4 py-3.5")}>
            <Base.Title className="type-label first-letter:uppercase">{name ?? children}</Base.Title>
            <Base.Description render={<div />} className="type-small mt-1 text-muted-foreground">
              {definition}
            </Base.Description>
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
