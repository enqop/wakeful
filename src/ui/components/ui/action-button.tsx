"use client";

import { Check, X } from "lucide-react";
import * as React from "react";
import { cn } from "../lib/cn";
import { Button, type ButtonProps } from "./button";
import { Spinner } from "./spinner";

export interface ActionButtonProps extends Omit<ButtonProps, "onClick" | "loading" | "size"> {
  /** The work. The button waits for the promise and then says how it went. */
  onAction: () => unknown;
  /** What it says when that worked: "Copied". */
  done: string;
  /** What it says when it didn't. @default "Didn't work" */
  failed?: string;
  /** @default "default" */
  size?: "sm" | "default" | "lg";
}

type State = "idle" | "busy" | "done" | "failed";

/**
 * A button that turns into its own result: it closes to a ring while it works, and opens again
 * with the answer.
 *
 * **Use** for one short action whose result has no other place to show: copy, send, save.
 *
 * **Avoid** it when the result shows on the page anyway, and for work that takes longer than a
 * few seconds: use `Button` with `loading`, and `Progress`.
 */
export function ActionButton({
  onAction,
  done,
  failed = "Didn't work",
  children,
  className,
  variant,
  disabled,
  ...props
}: ActionButtonProps) {
  const [state, setState] = React.useState<State>("idle");
  const button = React.useRef<HTMLButtonElement>(null);
  const face = React.useRef<HTMLSpanElement>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  React.useEffect(() => () => clearTimeout(timer.current), []);

  // A width that isn't written down can't be animated, so it is measured for every face.
  React.useLayoutEffect(() => {
    const element = button.current;
    if (!element?.style.width || !face.current) return;
    const { paddingInlineStart, paddingInlineEnd } = getComputedStyle(element);
    const room = Number.parseFloat(paddingInlineStart) + Number.parseFloat(paddingInlineEnd);
    element.style.width =
      state === "busy" ? `${element.offsetHeight}px` : `${face.current.offsetWidth + room + 2}px`;
  }, [state]);

  const run = async () => {
    if (state === "busy") return;
    clearTimeout(timer.current);
    if (button.current) button.current.style.width = `${button.current.offsetWidth}px`;
    setState("busy");
    const least = new Promise((resolve) => setTimeout(resolve, 380));
    let next: State = "done";
    try {
      await Promise.all([onAction(), least]);
    } catch {
      next = "failed";
    }
    setState(next);
    timer.current = setTimeout(() => setState("idle"), 1900);
  };

  return (
    <Button
      ref={button}
      variant={state === "done" ? "signal" : state === "failed" ? "destructive" : variant}
      disabled={disabled}
      aria-busy={state === "busy" || undefined}
      onClick={run}
      onTransitionEnd={(event) => {
        // At rest it is as wide as its text again, whatever happens to the text.
        if (state === "idle" && event.propertyName === "width") event.currentTarget.style.width = "";
      }}
      className={cn(
        "overflow-clip transition-[width,color,background-color,box-shadow,translate,scale] duration-(--duration-slow) ease-(--ease-settle)",
        className,
      )}
      {...props}
    >
      <span ref={face} key={state} className="enter inline-flex items-center gap-[inherit]">
        {state === "idle" && children}
        {state === "busy" && <Spinner label={null} />}
        {state === "done" && (
          <>
            <Check /> {done}
          </>
        )}
        {state === "failed" && (
          <>
            <X /> {failed}
          </>
        )}
      </span>
      <span role="status" className="sr-only">
        {state === "done" ? done : state === "failed" ? failed : ""}
      </span>
    </Button>
  );
}
