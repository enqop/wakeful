"use client";

import { AlertDialog as Base } from "@base-ui/react/alert-dialog";
import type * as React from "react";
import { cn } from "../lib/cn";
import { usePortalContainer } from "../lib/portal";
import { backdrop } from "../lib/styles";
import { Button } from "./button";

export interface AlertDialogProps extends Base.Root.Props {
  /** Whether it is open, when you control it. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * Asks before something that can't be undone. It has to be answered; pressing outside does nothing.
 *
 * ```tsx
 * <AlertDialog>
 *   <AlertDialogTrigger render={<Button variant="destructive">Delete project</Button>} />
 *   <AlertDialogContent
 *     title="Delete “atlas”?"
 *     description="Its 14 deploys and all logs are deleted too. This can't be undone."
 *     action="Delete project"
 *     onAction={remove}
 *   />
 * </AlertDialog>
 * ```
 *
 * **Use** the name of the thing in the `title`, what will be lost in the `description`, and the
 * verb again in `action`.
 *
 * **Avoid** it for anything that can be undone. Do it, then offer "Undo" in a `toast`.
 */
export function AlertDialog(props: AlertDialogProps) {
  return <Base.Root {...props} />;
}

/** Opens the question. Pass the button as `render`. */
export function AlertDialogTrigger(props: Base.Trigger.Props) {
  return <Base.Trigger {...props} />;
}

export interface AlertDialogContentProps {
  /** The question, with the name of the thing: "Delete “atlas”?" */
  title: React.ReactNode;
  /** What happens if they go on. */
  description: React.ReactNode;
  /** The verb and its object: "Delete project". */
  action: string;
  onAction?: () => void;
  /** @default "Cancel" */
  cancel?: string;
  /** `default` is for steps that are final but remove nothing, such as sending. @default "destructive" */
  tone?: "destructive" | "default";
  /** More content, such as a field to type the name in. */
  children?: React.ReactNode;
  className?: string;
}

/** The question and its two answers. */
export function AlertDialogContent({
  title,
  description,
  action,
  onAction,
  cancel = "Cancel",
  tone = "destructive",
  children,
  className,
}: AlertDialogContentProps) {
  const container = usePortalContainer();
  return (
    <Base.Portal container={container}>
      <Base.Backdrop className={backdrop} />
      <Base.Viewport className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto p-3 sm:items-center sm:p-6">
        <Base.Popup
          className={cn(
            "surface w-full max-w-110 frosted bg-popover p-6 shadow-overlay outline-none transition-[opacity,translate] duration-(--duration-slow) ease-(--ease-move) data-ending-style:opacity-0 data-ending-style:duration-(--duration-base) data-starting-style:translate-y-6 data-starting-style:opacity-0",
            className,
          )}
        >
          <Base.Title className="type-heading">{title}</Base.Title>
          <Base.Description className="type-small mt-2 text-pretty text-muted-foreground">
            {description}
          </Base.Description>
          {children && <div className="mt-5">{children}</div>}
          <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Base.Close render={<Button variant="outline">{cancel}</Button>} />
            <Base.Close render={<Button variant={tone}>{action}</Button>} onClick={onAction} />
          </div>
        </Base.Popup>
      </Base.Viewport>
    </Base.Portal>
  );
}
