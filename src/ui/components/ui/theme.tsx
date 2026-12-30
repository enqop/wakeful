"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import * as React from "react";
import { cn } from "../lib/cn";
import { PortalContext } from "../lib/portal";
import { withTransition } from "../lib/transition";
import { IconButton } from "./icon-button";

export interface ThemeProps extends React.ComponentProps<"div"> {
  /** The theme's name, as in `[data-theme="…"]`. Its CSS file has to be imported. */
  name?: string;
  /** Forces light or dark. Left out, it follows the surrounding page. */
  mode?: "light" | "dark";
}

/**
 * Shows one part of a page in another theme. Popups opened inside it stay in that theme.
 *
 * **Use** to show a product in its own identity on a page that belongs to another,
 * or to turn one section light or dark.
 *
 * **Avoid** it for the theme of the whole app. Put `data-theme` on `<html>` instead,
 * so the first paint is already right.
 */
export function Theme({ name, mode, className, children, ...props }: ThemeProps) {
  const [portal, setPortal] = React.useState<HTMLElement | null>(null);
  return (
    <div data-theme={name} data-mode={mode} className={cn("text-foreground", className)} {...props}>
      <PortalContext value={portal}>{children}</PortalContext>
      <div ref={setPortal} />
    </div>
  );
}

export type ColorMode = "light" | "dark" | "system";

const KEY = "color-mode";
const EVENT = "enqop:color-mode";

/**
 * A script for `<head>` that applies the stored light or dark choice before the first paint.
 *
 * ```tsx
 * <script dangerouslySetInnerHTML={{ __html: colorModeScript }} />
 * ```
 */
export const colorModeScript = `try{var m=localStorage.getItem("${KEY}");if(m==="light"||m==="dark"||m==="system")document.documentElement.dataset.mode=m}catch(e){}`;

function read(): ColorMode {
  const mode = document.documentElement.dataset.mode;
  return mode === "dark" || mode === "system" ? mode : "light";
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

/** Reads and sets light, dark or system mode for the whole page. Light until set. Remembers the choice. */
export function useColorMode(): [ColorMode, (mode: ColorMode) => void] {
  const mode = React.useSyncExternalStore<ColorMode>(subscribe, read, () => "light");
  const setMode = React.useCallback((next: ColorMode) => {
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Storage can be blocked. The choice then lasts until the page closes.
    }
    withTransition(() => {
      document.documentElement.dataset.mode = next;
      window.dispatchEvent(new Event(EVENT));
    });
  }, []);
  return [mode, setMode];
}

const modes = {
  light: { next: "dark", icon: <Sun />, label: "Light" },
  dark: { next: "system", icon: <Moon />, label: "Dark" },
  system: { next: "light", icon: <Monitor />, label: "Same as device" },
} as const;

/**
 * A button that steps through light, dark and the device's setting.
 *
 * **Use** once per app, in the header or the sidebar footer. Add `colorModeScript` to
 * `<head>` too, or the page flashes in the wrong mode when it loads.
 */
export function ColorModeButton(props: Omit<React.ComponentProps<typeof IconButton>, "label" | "icon">) {
  const [mode, setMode] = useColorMode();
  const { icon, label, next } = modes[mode];
  return (
    <IconButton
      variant="ghost"
      label={`Colour mode: ${label.toLowerCase()}`}
      icon={icon}
      onClick={() => setMode(next)}
      {...props}
    />
  );
}
