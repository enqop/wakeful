/** Class names shared by several components. Internal. */

/** The box of every one-line control: Input, Select, Combobox, NumberField. */
export const controlBox =
  "h-(--control-height) w-full min-w-0 rounded-control border border-input bg-field text-ui text-foreground transition-[border-color,box-shadow,background-color] duration-(--duration-fast) placeholder:text-muted-foreground hover:border-foreground data-invalid:border-destructive disabled:cursor-not-allowed disabled:opacity-50 data-disabled:cursor-not-allowed data-disabled:opacity-50 pointer-coarse:text-base";

/** The panel of every floating layer: menus, selects, popovers. */
export const popupBox =
  "origin-(--transform-origin) frosted rounded-surface border bg-popover text-popover-foreground shadow-overlay outline-none transition-[opacity,scale,translate] duration-(--duration-base) ease-(--ease-move) data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-ending-style:duration-(--duration-fast) data-starting-style:scale-[0.97] data-starting-style:opacity-0";

/** One row in a menu, a select or a command list. */
export const itemRow =
  "relative flex min-h-8.5 cursor-default select-none items-center gap-2.5 rounded-item px-2.5 py-1.5 text-ui leading-snug shadow-none! outline-none data-highlighted:bg-accent data-disabled:pointer-events-none data-disabled:opacity-45 pointer-coarse:min-h-11 [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0";

/** The dimmed page behind a dialog or a sheet. */
export const backdrop =
  "fixed inset-0 z-50 bg-scrim transition-opacity duration-(--duration-slow) ease-(--ease-move) data-ending-style:opacity-0 data-starting-style:opacity-0";
