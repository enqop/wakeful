"use client";

import { Input as Base } from "@base-ui/react/input";
import { Eye, EyeOff } from "lucide-react";
import * as React from "react";
import { cn } from "../lib/cn";
import { controlBox } from "../lib/styles";

export interface InputProps extends Omit<Base.Props, "className" | "prefix"> {
  value?: string | number | readonly string[];
  defaultValue?: string | number | readonly string[];
  /** Receives the text. `onChange` works too and receives the event. */
  onValueChange?: (value: string) => void;
  /** An icon or a short unit inside the box, before the text. */
  leading?: React.ReactNode;
  /** An icon, a unit or an `IconButton size="sm"` inside the box, after the text. */
  trailing?: React.ReactNode;
  className?: string;
}

const affix =
  "pointer-events-none absolute inset-y-0 flex items-center text-muted-foreground [&_svg]:size-4.5";

/**
 * One line of text.
 *
 * **Use** inside `Field`. Set `type`, `inputMode` and `autoComplete`, so phones show the right
 * keyboard and browsers can fill it in. Make it as wide as the answer is long.
 */
export function Input({ leading, trailing, className, ...props }: InputProps) {
  const input = (
    <Base
      className={cn(controlBox, "px-3.5", leading && "ps-10.5", trailing && "pe-11", className)}
      {...props}
    />
  );
  if (!leading && !trailing) return input;
  return (
    <span className="relative block w-full">
      {leading && <span className={cn(affix, "start-3.5")}>{leading}</span>}
      {input}
      {trailing && (
        <span
          className={cn(
            affix,
            "end-1.5 min-w-8 justify-center [&_a]:pointer-events-auto [&_button]:pointer-events-auto",
          )}
        >
          {trailing}
        </span>
      )}
    </span>
  );
}

/**
 * A password with a button that shows it.
 *
 * **Use** `autoComplete="current-password"` to sign in and `"new-password"` to choose one.
 * Don't block pasting.
 */
export function PasswordInput(props: Omit<InputProps, "type" | "trailing">) {
  const [shown, setShown] = React.useState(false);
  return (
    <Input
      spellCheck={false}
      autoCapitalize="none"
      {...props}
      type={shown ? "text" : "password"}
      trailing={
        <button
          type="button"
          aria-label="Show password"
          aria-pressed={shown}
          onClick={() => setShown(!shown)}
          className="inline-flex size-8 items-center justify-center rounded-sm hover:bg-accent hover:text-foreground"
        >
          {shown ? <EyeOff /> : <Eye />}
        </button>
      }
    />
  );
}
