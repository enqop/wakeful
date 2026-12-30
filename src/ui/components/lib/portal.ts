"use client";

import * as React from "react";

export const PortalContext = React.createContext<HTMLElement | null>(null);

/** Where popups are mounted, so they stay inside the nearest `Theme`. */
export function usePortalContainer() {
  return React.use(PortalContext) ?? undefined;
}
