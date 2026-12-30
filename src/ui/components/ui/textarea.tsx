"use client";

import { Field } from "@base-ui/react/field";
import type * as React from "react";
import { cn } from "../lib/cn";
import { controlBox } from "../lib/styles";

export interface TextareaProps extends React.ComponentProps<"textarea"> {
  /** Lines shown while it is empty. It grows with the text. @default 3 */
  rows?: number;
}

/**
 * Several lines of text. It grows as people write.
 *
 * **Use** inside `Field`, for answers longer than a sentence.
 */
export function Textarea({ rows = 3, className, ...props }: TextareaProps) {
  return (
    <Field.Control
      render={<textarea rows={rows} {...props} />}
      className={cn(
        controlBox,
        "field-sizing-content h-auto max-h-96 min-h-[calc(var(--rows)*1.5em+1.5rem)] resize-y rounded-field px-3.5 py-2.5 leading-normal",
        className,
      )}
      style={{ "--rows": rows } as React.CSSProperties}
    />
  );
}
