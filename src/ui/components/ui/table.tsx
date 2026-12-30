"use client";

import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import type * as React from "react";
import { cn } from "../lib/cn";

export interface TableProps extends React.ComponentProps<"table"> {
  /** Names the table for screen readers, and the scroll area around it. */
  label: string;
  /** Keeps the header visible while the table scrolls. Give `containerClassName` a max height. */
  stickyHeader?: boolean;
  containerClassName?: string;
}

/**
 * Many records with the same facts, to compare or to scan.
 *
 * ```tsx
 * <Table label="Services">
 *   <TableHeader>
 *     <TableRow>
 *       <TableHead>Service</TableHead>
 *       <TableHead align="end" sort="descending" onSort={…}>p95</TableHead>
 *     </TableRow>
 *   </TableHeader>
 *   <TableBody>
 *     <TableRow selected>
 *       <TableCell>checkout</TableCell>
 *       <TableCell align="end">212 ms</TableCell>
 *     </TableRow>
 *   </TableBody>
 * </Table>
 * ```
 *
 * **Use** `align="end"` for numbers, in the head and in the cells. The first column names the
 * record. On a narrow screen the table scrolls sideways inside its own frame.
 *
 * **Avoid** it for layout and for a single record (use `DescriptionList`).
 */
export function Table({ label, stickyHeader, className, containerClassName, ...props }: TableProps) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a scroll area needs a name and has to take focus
    <div
      role="region"
      aria-label={label}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: lets keyboard users scroll
      tabIndex={0}
      className={cn("relative w-0 min-w-full overflow-auto -outline-offset-2", containerClassName)}
    >
      <table
        aria-label={label}
        data-sticky={stickyHeader || undefined}
        className={cn("group/table type-small w-full border-separate border-spacing-0", className)}
        {...props}
      />
    </div>
  );
}

/** The row of headings. */
export function TableHeader(props: React.ComponentProps<"thead">) {
  return <thead {...props} />;
}

/** The records. */
export function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return <tbody className={cn("[&>tr:last-child>*]:border-b-0", className)} {...props} />;
}

export interface TableRowProps extends React.ComponentProps<"tr"> {
  /** Marks the row as chosen or current. */
  selected?: boolean;
}

/** One record, or the headings. */
export function TableRow({ selected, className, ...props }: TableRowProps) {
  return (
    <tr
      aria-selected={selected}
      className={cn(
        "transition-colors duration-(--duration-fast) [tbody>&]:hover:bg-accent",
        selected && "bg-hold-soft hover:bg-hold-soft!",
        className,
      )}
      {...props}
    />
  );
}

export interface TableHeadProps extends Omit<React.ComponentProps<"th">, "align"> {
  /** @default "start" */
  align?: "start" | "center" | "end";
  /** The current order of this column. Set it on every column that can be sorted. */
  sort?: "ascending" | "descending" | "none";
  /** Called when the heading is pressed. */
  onSort?: () => void;
}

const alignment = { start: "text-start", center: "text-center", end: "text-end tabular-nums" };

/** The heading of a column. With `sort` and `onSort` it can be pressed to sort by it. */
export function TableHead({ align = "start", sort, onSort, className, children, ...props }: TableHeadProps) {
  const Icon = sort === "ascending" ? ArrowUp : sort === "descending" ? ArrowDown : ChevronsUpDown;
  return (
    <th
      scope="col"
      aria-sort={sort}
      className={cn(
        "h-10 whitespace-nowrap border-separator border-b px-4 align-middle font-medium first:ps-5 last:pe-5 text-muted-foreground group-data-sticky/table:sticky group-data-sticky/table:top-0 group-data-sticky/table:z-1 group-data-sticky/table:bg-card",
        alignment[align],
        className,
      )}
      {...props}
    >
      {onSort ? (
        <button
          type="button"
          onClick={onSort}
          className={cn(
            "-mx-2 inline-flex h-7 items-center gap-1 rounded-sm px-2 hover:bg-accent hover:text-foreground",
            sort !== "none" && "text-foreground",
            align === "end" && "flex-row-reverse",
          )}
        >
          {children}
          <Icon aria-hidden className={cn("size-3.5", sort === "none" && "opacity-50")} />
        </button>
      ) : (
        children
      )}
    </th>
  );
}

export interface TableCellProps extends Omit<React.ComponentProps<"td">, "align"> {
  /** @default "start" */
  align?: "start" | "center" | "end";
}

/** One fact. Use the first cell for the name of the record. */
export function TableCell({ align = "start", className, ...props }: TableCellProps) {
  return (
    <td
      className={cn(
        "border-separator border-b px-4 py-3 align-middle first:ps-5 last:pe-5",
        alignment[align],
        className,
      )}
      {...props}
    />
  );
}

/** A sentence about the whole table, below it. */
export function TableCaption({ className, ...props }: React.ComponentProps<"caption">) {
  return (
    <caption
      className={cn("type-caption caption-bottom px-5 py-3 text-start text-muted-foreground", className)}
      {...props}
    />
  );
}
