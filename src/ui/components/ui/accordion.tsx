"use client";

import { Accordion as Base } from "@base-ui/react/accordion";
import { Plus } from "lucide-react";
import type * as React from "react";
import { cn } from "../lib/cn";

export interface AccordionProps {
  /** `[{ title, content }]`. `value` identifies an item and defaults to its position. */
  items: { value?: string; title: React.ReactNode; content: React.ReactNode }[];
  /** The `value`s that start open. */
  defaultValue?: string[];
  /** Lets several be open at once. @default true */
  multiple?: boolean;
  /** The heading level of the titles. @default "h3" */
  as?: "h2" | "h3" | "h4";
  className?: string;
}

/**
 * Sections that open under their titles.
 *
 * **Use** for questions and details that most people skip. Write titles that tell people
 * whether to open them.
 *
 * **Avoid** it to shorten a page people need to read in full.
 */
export function Accordion({
  items,
  defaultValue,
  multiple = true,
  as: Heading = "h3",
  className,
}: AccordionProps) {
  return (
    <Base.Root
      multiple={multiple}
      defaultValue={defaultValue}
      className={cn("border-separator border-t", className)}
    >
      {items.map((item, index) => (
        <Base.Item
          key={item.value ?? index}
          value={item.value ?? String(index)}
          className="border-separator border-b"
        >
          <Base.Header render={<Heading />}>
            <Base.Trigger className="group type-label flex w-full items-center justify-between gap-6 rounded-sm py-4 text-start underline-offset-4 hover:underline">
              {item.title}
              <Plus
                aria-hidden
                className="size-4.5 shrink-0 text-muted-foreground transition-[rotate] duration-(--duration-base) ease-(--ease-settle) group-data-panel-open:rotate-45"
              />
            </Base.Trigger>
          </Base.Header>
          <Base.Panel className="h-(--accordion-panel-height) overflow-hidden transition-[height] duration-(--duration-slow) ease-(--ease-move) data-ending-style:h-0 data-starting-style:h-0">
            <div className="type-body measure pb-5 text-muted-foreground">{item.content}</div>
          </Base.Panel>
        </Base.Item>
      ))}
    </Base.Root>
  );
}
