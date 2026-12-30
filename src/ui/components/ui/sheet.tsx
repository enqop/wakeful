"use client";

import { Drawer as Base } from "@base-ui/react/drawer";
import { X } from "lucide-react";
import * as React from "react";
import { cn } from "../lib/cn";
import { usePortalContainer } from "../lib/portal";
import { IconButton } from "./icon-button";

type Side = "left" | "right" | "bottom";

const SideContext = React.createContext<Side>("right");

const directions = { left: "left", right: "right", bottom: "down" } as const;

export interface SheetProps extends Omit<Base.Root.Props, "swipeDirection"> {
  /** The edge it comes from. @default "right" */
  side?: Side;
  /** Whether it is open, when you control it. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * A panel from the edge of the screen, for details or controls that go with the page.
 *
 * ```tsx
 * <Sheet>
 *   <SheetTrigger render={<Button variant="outline">Filters</Button>} />
 *   <SheetContent title="Filters">…</SheetContent>
 * </Sheet>
 * ```
 *
 * **Use** `right` for the details of a row, `left` for navigation on a phone, `bottom` for a
 * short list of choices on a phone. It can be swiped away.
 *
 * **Avoid** it for a question that needs an answer: use `Dialog`.
 */
export function Sheet({ side = "right", ...props }: SheetProps) {
  return (
    <SideContext value={side}>
      <Base.Root swipeDirection={directions[side]} {...props} />
    </SideContext>
  );
}

/** Opens the sheet. Pass the button as `render`. */
export function SheetTrigger(props: Base.Trigger.Props) {
  return <Base.Trigger {...props} />;
}

/** Closes the sheet. Pass the button as `render`. */
export function SheetClose(props: Base.Close.Props) {
  return <Base.Close {...props} />;
}

export interface SheetContentProps extends Omit<Base.Popup.Props, "className" | "title"> {
  /** The sheet's heading and its name for screen readers. */
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Stays at the bottom while the content scrolls. */
  footer?: React.ReactNode;
  className?: string;
}

const sides: Record<Side, string> = {
  right:
    "ms-auto h-full w-[min(100%,26rem)] border-s translate-x-(--drawer-swipe-movement-x) data-ending-style:translate-x-full data-starting-style:translate-x-full",
  left: "me-auto h-full w-[min(88%,20rem)] border-e translate-x-(--drawer-swipe-movement-x) data-ending-style:-translate-x-full data-starting-style:-translate-x-full",
  bottom:
    "mt-auto max-h-[85dvh] w-full rounded-t-surface border-t translate-y-(--drawer-swipe-movement-y) data-ending-style:translate-y-full data-starting-style:translate-y-full",
};

/** The panel. It scrolls by itself. */
export function SheetContent({
  title,
  description,
  footer,
  className,
  children,
  ...props
}: SheetContentProps) {
  const container = usePortalContainer();
  const side = React.use(SideContext);
  return (
    <Base.Portal container={container}>
      <Base.Backdrop className="fixed inset-0 z-50 bg-scrim opacity-[calc(1-var(--drawer-swipe-progress,0))] transition-opacity duration-(--duration-slow) ease-(--ease-move) data-ending-style:opacity-0 data-starting-style:opacity-0 data-swiping:duration-0" />
      <Base.Viewport className="fixed inset-0 z-50 flex">
        <Base.Popup
          className={cn(
            "flex touch-auto flex-col frosted bg-popover text-popover-foreground shadow-overlay outline-none transition-[translate] duration-(--duration-slow) ease-(--ease-move) data-swiping:duration-0 data-swiping:select-none",
            sides[side],
            className,
          )}
          {...props}
        >
          {side === "bottom" && (
            <span aria-hidden className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-foreground/20" />
          )}
          <div className="flex items-start gap-4 px-5 pt-5">
            <div className="min-w-0 flex-1">
              <Base.Title className="type-heading">{title}</Base.Title>
              {description && (
                <Base.Description className="type-small mt-1 text-muted-foreground">
                  {description}
                </Base.Description>
              )}
            </div>
            <Base.Close
              render={
                <IconButton
                  label="Close"
                  icon={<X />}
                  size="sm"
                  tooltip={false}
                  className="-me-1.5 -mt-0.5"
                />
              }
            />
          </div>
          <Base.Content className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
            {children}
          </Base.Content>
          {footer && (
            <div className="flex items-center justify-end gap-2.5 border-separator border-t px-5 py-4">
              {footer}
            </div>
          )}
        </Base.Popup>
      </Base.Viewport>
    </Base.Portal>
  );
}
