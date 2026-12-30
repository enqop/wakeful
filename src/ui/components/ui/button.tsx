"use client";

import { Button as BaseButton } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";
import { cn } from "../lib/cn";
import { useLink } from "./provider";
import { Spinner } from "./spinner";

export const buttonVariants = cva(
  "pressable touch-target type-label inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-control border border-transparent no-underline data-disabled:not-aria-busy:opacity-45 [&_svg:not([class*='size-'])]:size-[1.2em] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-fill bg-(image:--sheen-fill) bg-origin-border hover:bg-[color-mix(in_oklab,var(--primary)_90%,var(--primary-foreground))]",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklab,var(--secondary)_90%,var(--foreground))]",
        outline:
          "border-edge bg-card text-card-foreground shadow-control hover:bg-[color-mix(in_oklab,var(--card)_94%,var(--foreground))]",
        ghost: "hover:bg-accent hover:text-accent-foreground aria-expanded:bg-accent",
        signal:
          "bg-signal text-signal-foreground shadow-fill bg-(image:--sheen-fill) bg-origin-border hover:bg-[color-mix(in_oklab,var(--signal)_88%,oklch(from_var(--signal-foreground)_calc(1-l)_0_0))]",
        link: "h-auto! rounded-sm! px-0! font-medium underline decoration-foreground/40 underline-offset-4 hover:decoration-foreground",
        destructive:
          "bg-destructive text-destructive-foreground shadow-fill bg-(image:--sheen-fill) bg-origin-border hover:bg-[color-mix(in_oklab,var(--destructive)_88%,oklch(from_var(--destructive-foreground)_calc(1-l)_0_0))]",
      },
      size: {
        sm: "h-[calc(var(--control-height)*0.8)] gap-1.5 px-2.5 text-[calc(var(--ui-text)*0.93)]",
        default: "h-(--control-height) px-3.5",
        lg: "h-[calc(var(--control-height)*1.2)] px-5 text-[calc(var(--ui-text)*1.07)]",
        icon: "size-(--control-height)",
        "icon-sm": "size-[calc(var(--control-height)*0.8)]",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps
  extends Omit<BaseButton.Props, "className">,
    VariantProps<typeof buttonVariants> {
  /**
   * How much attention it asks for.
   * `default` is the main action, one per view. `outline` and `secondary` are for the others.
   * `ghost` is for toolbars and dense rows. `signal` starts something live, such as a run.
   * `link` is for an action inside a sentence or a table row.
   * `destructive` removes something for good.
   * @default "default"
   */
  variant?: "default" | "secondary" | "outline" | "ghost" | "link" | "signal" | "destructive";
  /** `icon` and `icon-sm` are square; prefer `IconButton`, which also asks for a label. @default "default" */
  size?: "sm" | "default" | "lg" | "icon" | "icon-sm";
  /** Set `submit` for the button that sends a form. @default "button" */
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  onClick?: React.MouseEventHandler<HTMLElement>;
  /** Shows a spinner, keeps the width and blocks presses. The button stays focusable. */
  loading?: boolean;
  className?: string;
}

/**
 * Does something on this page.
 *
 * **Use** a verb and its object as the text: "Save changes", not "OK". Put an icon before the
 * text when it helps people find the action again. One `default` button per view.
 *
 * **Avoid** it for going somewhere: use `ButtonLink`. For a button with only an icon use
 * `IconButton`. Don't disable a submit button to signal missing fields; let people press it
 * and show what is missing.
 */
export function Button({
  className,
  variant,
  size,
  loading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <BaseButton
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      focusableWhenDisabled={loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        <>
          <span className="inline-flex items-center gap-[inherit] opacity-0">{children}</span>
          <Spinner label={null} className="absolute size-[1.35em]" />
        </>
      ) : (
        children
      )}
    </BaseButton>
  );
}

export interface ButtonLinkProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">,
    VariantProps<typeof buttonVariants> {
  href: string;
  /** Same as `Button`. @default "default" */
  variant?: "default" | "secondary" | "outline" | "ghost" | "link" | "signal" | "destructive";
  /** Same as `Button`. @default "default" */
  size?: "sm" | "default" | "lg" | "icon" | "icon-sm";
}

/**
 * A link that looks like a `Button`. It is a real `<a>`, so it can be opened in a new tab.
 *
 * **Use** for the one or two destinations a page wants people to take.
 *
 * **Avoid** it inside running text: write `<a className="link">` there.
 */
export function ButtonLink({ className, variant, size, ...props }: ButtonLinkProps) {
  const Link = useLink();
  return <Link className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
