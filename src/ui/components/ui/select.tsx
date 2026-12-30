"use client";

import { Select as Base } from "@base-ui/react/select";
import { Check, ChevronsUpDown } from "lucide-react";
import type * as React from "react";
import { cn } from "../lib/cn";
import { usePortalContainer } from "../lib/portal";
import { controlBox, itemRow, popupBox } from "../lib/styles";

export interface Option {
  value: string;
  label: string;
  /** A second line, for choices that need explaining. */
  description?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface OptionGroup {
  label: string;
  items: Option[];
}

/** Whether the list is split into titled groups. */
function isGrouped(items: readonly Option[] | readonly OptionGroup[]): items is readonly OptionGroup[] {
  const first = items[0];
  return first !== undefined && "items" in first;
}

export interface SelectProps {
  /** The choices, or groups of choices: `[{ value, label }]` or `[{ label, items }]`. */
  items: readonly Option[] | readonly OptionGroup[];
  /** Shown while nothing is chosen. @default "Choose one" */
  placeholder?: string;
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  /** The form field's name. */
  name?: string;
  required?: boolean;
  disabled?: boolean;
  /** Only needed outside a `Field`. */
  "aria-label"?: string;
  /** @default "default" */
  size?: "sm" | "default";
  className?: string;
}

/**
 * One choice from a short list, in a popup.
 *
 * ```tsx
 * <Field label="Region">
 *   <Select items={[{ value: "eu", label: "Europe" }, { value: "us", label: "United States" }]} />
 * </Field>
 * ```
 *
 * **Use** for five to fifteen choices that people know.
 *
 * **Avoid** it for two to four choices, where `RadioGroup` or `ToggleGroup` shows them all, and
 * for more than fifteen, where `Combobox` lets people type.
 */
export function Select({
  items,
  placeholder = "Choose one",
  value,
  defaultValue,
  onValueChange,
  size = "default",
  className,
  "aria-label": ariaLabel,
  ...props
}: SelectProps) {
  const container = usePortalContainer();
  const option = (item: Option) => (
    <Base.Item
      key={item.value}
      value={item.value}
      disabled={item.disabled}
      className={cn(itemRow, "pe-9 data-selected:font-medium")}
    >
      {item.icon}
      <span className="min-w-0">
        <Base.ItemText>{item.label}</Base.ItemText>
        {item.description && (
          <span className="type-caption block font-normal text-muted-foreground">{item.description}</span>
        )}
      </span>
      <Base.ItemIndicator className="absolute end-2.5">
        <Check />
      </Base.ItemIndicator>
    </Base.Item>
  );
  return (
    <Base.Root
      items={items as Option[]}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => onValueChange?.(next)}
      {...props}
    >
      <Base.Trigger
        aria-label={ariaLabel}
        className={cn(
          controlBox,
          "flex cursor-default select-none items-center justify-between gap-3 px-3.5 text-start data-placeholder:text-muted-foreground",
          size === "sm" &&
            "h-[calc(var(--control-height)*0.8)] w-auto px-2.5 text-[calc(var(--ui-text)*0.93)]",
          className,
        )}
      >
        <Base.Value placeholder={placeholder} className="truncate" />
        <Base.Icon className="shrink-0 text-muted-foreground">
          <ChevronsUpDown className="size-4" />
        </Base.Icon>
      </Base.Trigger>
      <Base.Portal container={container}>
        <Base.Positioner sideOffset={6} alignItemWithTrigger={false} className="z-60 outline-none">
          <Base.Popup className={cn(popupBox, "min-w-(--anchor-width) max-w-(--available-width)")}>
            <Base.List className="max-h-(--available-height) overflow-y-auto overscroll-contain p-1.5">
              {isGrouped(items)
                ? items.map((group) => (
                    <Base.Group key={group.label} className="not-first:mt-1.5">
                      <Base.GroupLabel className="type-caption px-2.5 pt-1.5 pb-1 text-muted-foreground">
                        {group.label}
                      </Base.GroupLabel>
                      {group.items.map(option)}
                    </Base.Group>
                  ))
                : items.map(option)}
            </Base.List>
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
