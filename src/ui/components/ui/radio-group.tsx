"use client";

import { Field } from "@base-ui/react/field";
import { Fieldset } from "@base-ui/react/fieldset";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup as Base } from "@base-ui/react/radio-group";
import type * as React from "react";
import { cn } from "../lib/cn";
import { fieldError, fieldHint, fieldLabel } from "./field";

export interface RadioItem {
  value: string;
  label: string;
  description?: string;
  /** Shown at the end of a card: a price, a badge. Only for `variant="card"`. */
  trailing?: React.ReactNode;
  disabled?: boolean;
}

export interface RadioGroupProps
  extends Omit<Base.Props<string>, "className" | "children" | "onValueChange" | "value" | "defaultValue"> {
  /** The question the options answer. */
  label: React.ReactNode;
  items: readonly RadioItem[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** The form field's name. */
  name?: string;
  description?: React.ReactNode;
  error?: React.ReactNode;
  /** `card` gives each option a box, for choices that need comparing. @default "list" */
  variant?: "list" | "card";
  /** Hides the label, but not from screen readers. */
  hideLabel?: boolean;
  className?: string;
}

const circle =
  "mt-px flex size-5 shrink-0 items-center justify-center rounded-full border border-input bg-field transition-colors duration-(--duration-fast) hover:border-foreground data-checked:border-primary data-invalid:border-destructive data-checked:bg-primary";

/**
 * One choice from two to five, all visible.
 *
 * **Use** `variant="card"` when each option has a description or a price. Preselect the option
 * most people want, if there is one.
 *
 * **Avoid** it for more than five options: use `Select`. To switch between views use
 * `ToggleGroup` or `Tabs`.
 */
export function RadioGroup({
  label,
  items,
  description,
  error,
  variant = "list",
  hideLabel,
  name,
  className,
  onValueChange,
  ...props
}: RadioGroupProps) {
  const card = variant === "card";
  return (
    <Field.Root name={name} invalid={error ? true : undefined} disabled={props.disabled}>
      <Fieldset.Root
        render={<Base {...props} onValueChange={(value) => onValueChange?.(value as string)} />}
        className="flex flex-col gap-3"
      >
        <div className={cn(hideLabel && "sr-only")}>
          <Fieldset.Legend className={fieldLabel}>{label}</Fieldset.Legend>
          {description && <Field.Description className={fieldHint}>{description}</Field.Description>}
        </div>
        <div className={cn(card ? "grid gap-3" : "flex flex-col gap-3", className)}>
          {items.map((item) => (
            <Field.Item key={item.value} disabled={item.disabled} className={cn(card && "flex")}>
              <Field.Label
                className={cn(
                  "flex cursor-pointer items-start gap-3 has-data-disabled:cursor-not-allowed has-data-disabled:opacity-50",
                  card
                    ? "w-full rounded-field border bg-card px-4 py-3.5 shadow-control transition-[background-color,border-color,box-shadow] duration-(--duration-fast) hover:bg-[color-mix(in_oklab,var(--card)_95%,var(--foreground))] has-data-checked:border-(--hold-edge) has-data-checked:bg-hold-soft"
                    : "w-fit pointer-coarse:py-1.5",
                )}
              >
                <Radio.Root value={item.value} className={circle}>
                  <Radio.Indicator className="size-2 rounded-full bg-primary-foreground transition-[scale] duration-(--duration-base) ease-(--ease-settle) data-starting-style:scale-0" />
                </Radio.Root>
                <span className="min-w-0 flex-1 text-ui leading-snug">
                  <span className={cn(card && "type-label")}>{item.label}</span>
                  {item.description && (
                    <span className="type-caption mt-0.5 block text-muted-foreground">
                      {item.description}
                    </span>
                  )}
                </span>
                {card && item.trailing && <span className="type-label shrink-0">{item.trailing}</span>}
              </Field.Label>
            </Field.Item>
          ))}
        </div>
        {error && (
          <Field.Error match className={fieldError}>
            {error}
          </Field.Error>
        )}
      </Fieldset.Root>
    </Field.Root>
  );
}
