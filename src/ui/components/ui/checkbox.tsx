"use client";

import { Checkbox as Base } from "@base-ui/react/checkbox";
import { CheckboxGroup as BaseGroup } from "@base-ui/react/checkbox-group";
import { Field } from "@base-ui/react/field";
import { Fieldset } from "@base-ui/react/fieldset";
import { Check, Minus } from "lucide-react";
import type * as React from "react";
import { cn } from "../lib/cn";
import { fieldError, fieldHint, fieldLabel } from "./field";

const box =
  "pressable mt-px flex size-5 shrink-0 items-center justify-center rounded-[min(var(--control-radius),0.375rem)] border border-input bg-field hover:border-foreground data-checked:border-primary data-indeterminate:border-primary data-invalid:border-destructive data-checked:bg-primary data-indeterminate:bg-primary";

const mark =
  "flex text-primary-foreground transition-[scale,opacity] duration-(--duration-base) ease-(--ease-settle) data-starting-style:scale-50 data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-(--duration-fast)";

function Box(props: Omit<Base.Root.Props, "className">) {
  return (
    <Base.Root className={box} {...props}>
      <Base.Indicator
        className={mark}
        render={(indicatorProps, state) => (
          <span {...indicatorProps}>
            {state.indeterminate ? (
              <Minus className="size-3.5 stroke-3" />
            ) : (
              <Check className="size-3.5 stroke-3" />
            )}
          </span>
        )}
      />
    </Base.Root>
  );
}

const row =
  "flex w-fit cursor-pointer items-start gap-3 has-data-disabled:cursor-not-allowed has-data-disabled:opacity-50 pointer-coarse:py-1.5";

export interface CheckboxProps extends Omit<Base.Root.Props, "className" | "children" | "render"> {
  /** Controls it. Leave it out and use `defaultChecked` when the form reads the value. */
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  /** Shows a dash: some, but not all, of the things below it are chosen. */
  indeterminate?: boolean;
  /** The form field's name. */
  name?: string;
  disabled?: boolean;
  /** What being checked means, as a statement: "Email me a weekly summary". */
  label: React.ReactNode;
  description?: React.ReactNode;
  error?: React.ReactNode;
  /** Hides the label, but not from screen readers. For the first column of a table. */
  hideLabel?: boolean;
  className?: string;
}

/**
 * One thing that can be on or off, applied when the form is sent.
 *
 * **Use** for agreeing, for options inside a form and for choosing rows.
 *
 * **Avoid** it for a setting that takes effect right away: use `Switch`. For several related
 * options use `CheckboxGroup`.
 */
export function Checkbox({ label, description, error, hideLabel, className, ...props }: CheckboxProps) {
  return (
    <Field.Root invalid={error ? true : undefined} className={className} disabled={props.disabled}>
      <Field.Label className={cn(row, hideLabel && "gap-0")}>
        <Box {...props} />
        <span className={cn("text-ui leading-snug", hideLabel && "sr-only")}>{label}</span>
      </Field.Label>
      {description && (
        <Field.Description className={cn(fieldHint, "ms-8 mt-0.5")}>{description}</Field.Description>
      )}
      {error && (
        <Field.Error match className={cn(fieldError, "ms-8 mt-0.5")}>
          {error}
        </Field.Error>
      )}
    </Field.Root>
  );
}

export interface CheckboxGroupProps extends Omit<BaseGroup.Props, "className" | "children"> {
  /** The chosen values. */
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
  /** The question the options answer. */
  label: React.ReactNode;
  items: readonly { value: string; label: string; description?: string; disabled?: boolean }[];
  description?: React.ReactNode;
  error?: React.ReactNode;
  /** The form field's name. */
  name?: string;
  className?: string;
}

/**
 * Any number of choices from a short list, all visible.
 *
 * **Use** for up to about eight options. Say so in the `description` if there is a limit.
 */
export function CheckboxGroup({
  label,
  items,
  description,
  error,
  name,
  className,
  ...props
}: CheckboxGroupProps) {
  return (
    <Field.Root name={name} invalid={error ? true : undefined} disabled={props.disabled}>
      <Fieldset.Root render={<BaseGroup {...props} />} className={cn("flex flex-col gap-3", className)}>
        <div>
          <Fieldset.Legend className={fieldLabel}>{label}</Fieldset.Legend>
          {description && <Field.Description className={fieldHint}>{description}</Field.Description>}
        </div>
        {items.map((item) => (
          <Field.Item key={item.value} disabled={item.disabled}>
            <Field.Label className={row}>
              <Box value={item.value} />
              <span className="text-ui leading-snug">{item.label}</span>
            </Field.Label>
            {item.description && (
              <Field.Description className={cn(fieldHint, "ms-8 mt-0.5")}>
                {item.description}
              </Field.Description>
            )}
          </Field.Item>
        ))}
        {error && (
          <Field.Error match className={fieldError}>
            {error}
          </Field.Error>
        )}
      </Fieldset.Root>
    </Field.Root>
  );
}
