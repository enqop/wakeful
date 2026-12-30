"use client";

import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup as Base } from "@base-ui/react/toggle-group";
import type * as React from "react";
import { cn } from "../lib/cn";

export interface ToggleItem {
  value: string;
  label: string;
  icon?: React.ReactNode;
  /** Shows only the icon. The label is still read out. */
  hideLabel?: boolean;
  disabled?: boolean;
}

export interface ToggleGroupProps {
  /** What is being chosen: "View", "Period". Read by screen readers, not shown. */
  label: string;
  items: readonly ToggleItem[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** @default "default" */
  size?: "sm" | "default";
  disabled?: boolean;
  className?: string;
}

/**
 * One choice from two to five short options, in one row. It takes effect right away.
 *
 * **Use** to change how the same content is shown: day, week or month; list or board.
 *
 * **Avoid** it to move between different content: use `Tabs`. In a form use `RadioGroup`.
 */
export function ToggleGroup({
  label,
  items,
  value,
  defaultValue,
  onValueChange,
  size = "default",
  disabled,
  className,
}: ToggleGroupProps) {
  return (
    <Base
      aria-label={label}
      disabled={disabled}
      value={value === undefined ? undefined : [value]}
      defaultValue={defaultValue === undefined ? undefined : [defaultValue]}
      onValueChange={(next, details) => {
        const [chosen] = next;
        // One option is always chosen, so pressing the current one changes nothing.
        if (chosen === undefined) details.cancel();
        else onValueChange?.(chosen as string);
      }}
      className={cn(
        "hold-list inline-flex w-fit max-w-full items-center gap-0.5 overflow-x-auto rounded-control bg-foreground/7 p-1 [--hold-fit:max(0px,calc(var(--control-radius)-0.25rem))] data-disabled:opacity-50",
        className,
      )}
    >
      {items.map((item) => (
        <Toggle
          key={item.value}
          value={item.value}
          disabled={item.disabled}
          aria-label={item.hideLabel ? item.label : undefined}
          className={cn(
            "inline-flex h-[calc(var(--control-height)-0.5rem)] items-center justify-center gap-2 whitespace-nowrap rounded-(--hold-fit) px-3 text-ui text-muted-foreground transition-colors duration-(--duration-fast) hover:text-foreground data-disabled:opacity-45 data-pressed:hold data-pressed:font-medium data-pressed:hover:text-(--hold-foreground) [&_svg]:size-4 [&_svg]:shrink-0",
            size === "sm" &&
              "h-[calc(var(--control-height)*0.8-0.5rem)] px-2.5 text-[calc(var(--ui-text)*0.93)]",
            item.hideLabel && "aspect-square px-0",
          )}
        >
          {item.icon}
          {!item.hideLabel && item.label}
        </Toggle>
      ))}
    </Base>
  );
}
