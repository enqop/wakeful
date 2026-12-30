"use client";

import * as React from "react";
import { cn } from "../lib/cn";

const symbols: Record<string, [mac: string, other: string]> = {
  mod: ["⌘", "Ctrl"],
  alt: ["⌥", "Alt"],
  shift: ["⇧", "Shift"],
  ctrl: ["⌃", "Ctrl"],
  enter: ["↵", "Enter"],
  esc: ["Esc", "Esc"],
  up: ["↑", "↑"],
  down: ["↓", "↓"],
  left: ["←", "←"],
  right: ["→", "→"],
};

const subscribe = () => () => {};

/** Whether this is an Apple device. False while rendering on the server. */
export function useIsMac() {
  return React.useSyncExternalStore(
    subscribe,
    () => /Mac|iPhone|iPad/.test(navigator.userAgent),
    () => false,
  );
}

export interface KbdProps extends Omit<React.ComponentProps<"kbd">, "children"> {
  /** Keys joined with `+`. `mod` is ⌘ on Apple devices and Ctrl elsewhere: `"mod+k"`. */
  keys: string;
}

/**
 * A keyboard shortcut, written the way the reader's own keyboard writes it.
 *
 * **Use** beside an action that also has a shortcut. It only shows the keys; listening for
 * them is up to you.
 */
export function Kbd({ keys, className, ...props }: KbdProps) {
  const mac = useIsMac();
  const parts = keys.split("+").map((key) => {
    const symbol = symbols[key.toLowerCase()];
    if (symbol) return symbol[mac ? 0 : 1];
    return key.length === 1 ? key.toUpperCase() : key;
  });
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-[0.3125rem] border border-input/60 bg-muted px-1.5 font-sans text-[0.75rem] text-muted-foreground leading-none",
        className,
      )}
      {...props}
    >
      {parts.join(mac ? "" : "+")}
    </kbd>
  );
}
