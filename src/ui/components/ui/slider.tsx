"use client";

import { Slider as Base } from "@base-ui/react/slider";
import type * as React from "react";
import { cn } from "../lib/cn";

export interface SliderProps {
  /** What is being set. */
  label: React.ReactNode;
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  /** Called once, when the thumb is let go. Use it to save. */
  onValueCommitted?: (value: number) => void;
  /** @default 0 */
  min?: number;
  /** @default 100 */
  max?: number;
  /** @default 1 */
  step?: number;
  /** How the number is written: `(value) => \`${value} px\``. */
  format?: (value: number) => string;
  name?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * A number chosen by feel, on a line between two ends.
 *
 * **Use** when the effect can be seen while dragging: volume, zoom, a filter.
 *
 * **Avoid** it when the exact number matters: use `NumberField`.
 */
export function Slider({
  label,
  value,
  defaultValue,
  onValueChange,
  onValueCommitted,
  format = String,
  className,
  ...props
}: SliderProps) {
  return (
    <Base.Root
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => onValueChange?.(next as number)}
      onValueCommitted={(next) => onValueCommitted?.(next as number)}
      thumbAlignment="edge"
      className={cn("grid w-full grid-cols-[1fr_auto] gap-x-4 gap-y-1 data-disabled:opacity-50", className)}
      {...props}
    >
      <Base.Label className="type-label">{label}</Base.Label>
      <Base.Value className="type-small font-medium">{(_, values) => format(values[0] ?? 0)}</Base.Value>
      <Base.Control className="col-span-2 flex h-7 touch-none select-none items-center">
        <Base.Track className="h-1.5 w-full rounded-full bg-foreground/12">
          <Base.Indicator className="rounded-full bg-foreground" />
          <Base.Thumb
            getAriaValueText={(_, next) => format(next)}
            className="grip size-5 rounded-full transition-[scale] duration-(--duration-base) ease-(--ease-settle) hover:scale-110 data-dragging:scale-125 has-focus-visible:outline-2 has-focus-visible:outline-ring has-focus-visible:outline-offset-2 has-focus-visible:ring-2 has-focus-visible:ring-signal"
          />
        </Base.Track>
      </Base.Control>
    </Base.Root>
  );
}
