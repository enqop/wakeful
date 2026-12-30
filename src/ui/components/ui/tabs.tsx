"use client";

import { Tabs as Base } from "@base-ui/react/tabs";
import { cn } from "../lib/cn";

export interface TabsProps extends Omit<Base.Root.Props, "className"> {
  /** The `value` of the open tab, when you control it. */
  value?: string;
  /** The `value` of the tab that is open at first. */
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** @default "horizontal" */
  orientation?: "horizontal" | "vertical";
  className?: string;
}

/**
 * Different content in the same place, one panel at a time.
 *
 * ```tsx
 * <Tabs defaultValue="logs">
 *   <TabsList label="Deploy">
 *     <TabsTrigger value="logs">Logs</TabsTrigger>
 *     <TabsTrigger value="config">Config</TabsTrigger>
 *   </TabsList>
 *   <TabsContent value="logs">…</TabsContent>
 *   <TabsContent value="config">…</TabsContent>
 * </Tabs>
 * ```
 *
 * **Use** for two to six sides of the same thing, when people need one at a time.
 *
 * **Avoid** it when people compare the panels, for steps in an order (use `Steps`), and for
 * the pages of a site (use links).
 */
export function Tabs({ className, ...props }: TabsProps) {
  return (
    <Base.Root
      className={cn("flex min-w-0 flex-col gap-5 data-[orientation=vertical]:flex-row", className)}
      {...props}
    />
  );
}

export interface TabsListProps extends Omit<Base.List.Props, "className"> {
  /** Names the set of tabs for screen readers. */
  label: string;
  className?: string;
}

/** The row of tabs. The current one is held, and the hold slides when it changes. */
export function TabsList({ label, className, children, ...props }: TabsListProps) {
  return (
    <Base.List
      aria-label={label}
      className={cn(
        "hold-list flex max-w-full gap-1 overflow-x-auto overflow-y-hidden data-[orientation=vertical]:flex-col data-[orientation=vertical]:overflow-visible",
        className,
      )}
      {...props}
    >
      {children}
    </Base.List>
  );
}

export interface TabsTriggerProps extends Omit<Base.Tab.Props, "className"> {
  className?: string;
}

/** One tab. */
export function TabsTrigger({ className, ...props }: TabsTriggerProps) {
  return (
    <Base.Tab
      className={cn(
        "flex h-(--control-height) shrink-0 select-none items-center gap-2 whitespace-nowrap rounded-control px-4 text-ui text-muted-foreground -outline-offset-2 hover:text-foreground data-active:font-medium data-active:hold data-disabled:pointer-events-none data-disabled:opacity-45 [&_svg]:size-4",
        className,
      )}
      {...props}
    />
  );
}

export interface TabsContentProps extends Omit<Base.Panel.Props, "className"> {
  className?: string;
}

/** The panel for the tab with the same `value`. */
export function TabsContent({ className, ...props }: TabsContentProps) {
  return <Base.Panel className={cn("min-w-0 flex-1 rounded-sm outline-offset-4", className)} {...props} />;
}
