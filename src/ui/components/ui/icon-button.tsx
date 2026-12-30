"use client";

import type * as React from "react";
import { Button, type ButtonProps } from "./button";
import { Tooltip, type TooltipProps } from "./tooltip";

export interface IconButtonProps extends Omit<ButtonProps, "children" | "size" | "aria-label"> {
  /** What it does: "Copy link". Read by screen readers and shown as a tooltip. */
  label: string;
  /** A Lucide icon element. */
  icon: React.ReactNode;
  /** @default "default" */
  size?: "sm" | "default";
  /** Where the tooltip opens. `false` turns it off. @default "top" */
  tooltip?: TooltipProps["side"] | false;
  /** A keyboard shortcut to show in the tooltip, such as `"mod+c"`. */
  shortcut?: string;
}

/**
 * A square button with an icon and no visible text. Its `label` is required.
 *
 * **Use** for actions people repeat and whose icon is widely known: close, copy, search, more.
 *
 * **Avoid** it when the icon needs explaining. A `Button` with text is faster to understand.
 */
export function IconButton({
  label,
  icon,
  size = "default",
  variant = "ghost",
  tooltip = "top",
  shortcut,
  ...props
}: IconButtonProps) {
  const button = (
    <Button aria-label={label} variant={variant} size={size === "sm" ? "icon-sm" : "icon"} {...props}>
      {icon}
    </Button>
  );
  if (tooltip === false) return button;
  return (
    <Tooltip label={label} side={tooltip} shortcut={shortcut}>
      {button}
    </Tooltip>
  );
}
