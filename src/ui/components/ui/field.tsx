"use client";

import { Field as Base } from "@base-ui/react/field";
import { Fieldset as BaseFieldset } from "@base-ui/react/fieldset";
import { Form as BaseForm } from "@base-ui/react/form";
import type * as React from "react";
import { cn } from "../lib/cn";

export const fieldLabel = "type-label flex w-fit items-center gap-1.5";
export const fieldHint = "type-caption text-muted-foreground";
export const fieldError = "type-caption font-medium text-destructive-text";

export interface FieldProps extends Omit<Base.Root.Props, "className" | "invalid"> {
  /** What to enter, as a noun: "Email", "Project name". */
  label: React.ReactNode;
  /** Why it is needed or what it should look like. Shown before anything goes wrong. */
  description?: React.ReactNode;
  /** What is wrong and how to fix it. Marks the control as invalid. */
  error?: React.ReactNode;
  /** Adds "(optional)" to the label. Mark the few optional fields, not the many required ones. */
  optional?: boolean;
  /** The form field's name. `Form` uses it to place the errors from your server. */
  name?: string;
  disabled?: boolean;
  /** Hides the label, but not from screen readers. For a search box that is obvious from its place. */
  hideLabel?: boolean;
  className?: string;
}

/**
 * Gives one control its label, its hint and its error, and connects all three for screen readers.
 *
 * ```tsx
 * <Field label="Email" description="We send receipts here." error={errors.email}>
 *   <Input type="email" name="email" required />
 * </Field>
 * ```
 *
 * **Use** around every `Input`, `Textarea`, `Select`, `Combobox`, `NumberField` and
 * `OtpField`. Without `error` it shows the browser's own message when a `required` or `type`
 * rule fails.
 *
 * **Avoid** it around `Checkbox`, `Switch`, `RadioGroup`, `CheckboxGroup` and `Slider`: they
 * take their own `label`. Don't put the hint in the placeholder; it disappears when people start typing.
 */
export function Field({
  label,
  description,
  error,
  optional,
  hideLabel,
  className,
  children,
  ...props
}: FieldProps) {
  return (
    <Base.Root
      invalid={error ? true : undefined}
      className={cn("flex min-w-0 flex-col gap-2", className)}
      {...props}
    >
      <Base.Label className={cn(fieldLabel, hideLabel && "sr-only")}>
        {label}
        {optional && <span className="font-normal text-muted-foreground">(optional)</span>}
      </Base.Label>
      {children}
      {description && !error && <Base.Description className={fieldHint}>{description}</Base.Description>}
      {error ? (
        <Base.Error match className={fieldError}>
          {error}
        </Base.Error>
      ) : (
        <Base.Error className={fieldError} />
      )}
    </Base.Root>
  );
}

export interface FieldsetProps extends Omit<BaseFieldset.Root.Props, "className"> {
  /** What the fields have in common: "Shipping address". */
  legend: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
}

/**
 * A titled group of fields.
 *
 * **Use** when a form has more than one subject.
 */
export function Fieldset({ legend, description, className, children, ...props }: FieldsetProps) {
  return (
    <BaseFieldset.Root className={cn("flex min-w-0 flex-col gap-5", className)} {...props}>
      <div>
        <BaseFieldset.Legend className="type-subheading">{legend}</BaseFieldset.Legend>
        {description && <p className="type-small mt-1 text-muted-foreground">{description}</p>}
      </div>
      {children}
    </BaseFieldset.Root>
  );
}

export interface FormProps extends Omit<BaseForm.Props, "className"> {
  /** Messages from your server, by field `name`. */
  errors?: BaseForm.Props["errors"];
  /** Receives the values once every field is valid. */
  onFormSubmit?: BaseForm.Props["onFormSubmit"];
  className?: string;
}

/**
 * A form that checks its fields when it is submitted and moves focus to the first problem.
 *
 * Pass `errors={{ email: "…" }}` with messages from the server, by field `name`. Give each
 * `Field` the same `name`. `onFormSubmit` receives the values as an object.
 */
export function Form({ className, ...props }: FormProps) {
  return <BaseForm className={cn("flex flex-col gap-6", className)} {...props} />;
}
