"use client";

import { Toast as Base } from "@base-ui/react/toast";
import { CircleAlert, CircleCheck, X } from "lucide-react";
import type * as React from "react";
import { cn } from "../lib/cn";
import { usePortalContainer } from "../lib/portal";
import { buttonVariants } from "./button";
import { Spinner } from "./spinner";

const manager = Base.createToastManager();

export interface ToastOptions {
  description?: React.ReactNode;
  /** One thing to do about it, such as "Undo". */
  action?: { label: string; onClick: () => void };
  /** Milliseconds. `0` keeps it until it is closed. @default 5000 */
  duration?: number;
}

function add(type: string | undefined, title: React.ReactNode, options: ToastOptions = {}) {
  const { description, action, duration } = options;
  return manager.add({
    type,
    title,
    description,
    timeout: duration,
    // Errors interrupt a screen reader; the rest wait their turn.
    priority: type === "error" ? "high" : "low",
    actionProps: action && { children: action.label, onClick: action.onClick },
  });
}

/**
 * Says that something just happened. Call it from anywhere; `<Toaster />` shows it.
 *
 * ```tsx
 * toast("Link copied");
 * toast.success("Project archived", { action: { label: "Undo", onClick: restore } });
 * toast.error("Couldn't save", { description: "You're offline. We'll try again." });
 * toast.promise(save(), { loading: "Saving", success: "Saved", error: "Couldn't save" });
 * ```
 *
 * **Use** to confirm an action whose result can't be seen, and to offer "Undo".
 *
 * **Avoid** it for something people have to read or act on: it disappears. Use `Alert` for
 * that, and the `error` of `Field` for mistakes in a form.
 */
export const toast = Object.assign(
  (title: React.ReactNode, options?: ToastOptions) => add(undefined, title, options),
  {
    success: (title: React.ReactNode, options?: ToastOptions) => add("success", title, options),
    error: (title: React.ReactNode, options?: ToastOptions) => add("error", title, options),
    /** Shows one toast that follows a promise from start to end. Returns the promise. */
    promise: <Value,>(
      promise: Promise<Value>,
      text: {
        loading: string;
        success: string | ((value: Value) => string);
        error: string | ((error: unknown) => string);
      },
    ) => manager.promise(promise, text),
    /** Closes one toast, or all of them. */
    dismiss: (id?: string) => manager.close(id),
  },
);

const icons: Record<string, React.ReactNode> = {
  success: <CircleCheck className="text-success-text" />,
  error: <CircleAlert className="text-destructive-text" />,
  loading: <Spinner label={null} />,
};

function List() {
  const { toasts } = Base.useToastManager();
  return toasts.map((item) => (
    <Base.Root
      key={item.id}
      toast={item}
      swipeDirection={["down", "right"]}
      className={cn(
        "surface absolute inset-x-0 bottom-0 z-[calc(100-var(--toast-index))] h-(--toast-frontmost-height) origin-bottom select-none frosted bg-popover shadow-overlay transition-[translate,scale,opacity,height] duration-(--duration-slow) ease-(--ease-move)",
        "translate-x-(--toast-swipe-movement-x) translate-y-[calc(var(--toast-swipe-movement-y)-var(--toast-index)*0.6rem)] scale-[calc(1-var(--toast-index)*0.05)]",
        "data-expanded:h-(--toast-height) data-expanded:translate-y-[calc(var(--toast-offset-y)*-1+var(--toast-index)*-0.6rem+var(--toast-swipe-movement-y))] data-expanded:scale-100",
        "after:absolute after:inset-x-0 after:top-full after:h-3 after:content-['']",
        "data-starting-style:translate-y-[150%] data-ending-style:opacity-0 data-limited:opacity-0 [&[data-ending-style]:not([data-limited],[data-swipe-direction])]:translate-y-[150%] data-ending-style:data-[swipe-direction=right]:translate-x-[120%] data-ending-style:data-[swipe-direction=down]:translate-y-[150%]",
      )}
    >
      <Base.Content className="flex items-start gap-3 overflow-hidden py-3.5 ps-4 pe-2.5 transition-opacity duration-(--duration-base) data-behind:opacity-0 data-expanded:opacity-100">
        {item.type && icons[item.type] && (
          <span aria-hidden className="mt-0.5 shrink-0 [&_svg]:size-4.5">
            {icons[item.type]}
          </span>
        )}
        <div className="min-w-0 flex-1 py-px">
          <Base.Title className="type-label" />
          <Base.Description className="type-small mt-0.5 text-muted-foreground" />
        </div>
        <Base.Action
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), "-my-1 self-center shadow-none")}
        />
        <Base.Close
          aria-label="Close"
          className="inline-flex size-7 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground [&_svg]:size-4"
        >
          <X />
        </Base.Close>
      </Base.Content>
    </Base.Root>
  ));
}

export interface ToasterProps {
  /** How many are visible at once. @default 3 */
  limit?: number;
}

/**
 * Where toasts appear. Render it once, near the root of the app.
 */
export function Toaster({ limit = 3 }: ToasterProps) {
  const container = usePortalContainer();
  return (
    <Base.Provider toastManager={manager} limit={limit}>
      <Base.Portal container={container}>
        <Base.Viewport className="fixed inset-x-4 bottom-4 z-70 mx-auto w-auto sm:start-auto sm:end-6 sm:bottom-6 sm:w-95">
          <List />
        </Base.Viewport>
      </Base.Portal>
    </Base.Provider>
  );
}
