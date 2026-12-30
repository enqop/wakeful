"use client";

import * as React from "react";

export type LinkComponent = React.ElementType<
  React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }
>;

const LinkContext = React.createContext<LinkComponent>("a");

export interface LinkProviderProps {
  /** Your router's link. It receives `href` and the usual anchor props. */
  component: LinkComponent;
  children: React.ReactNode;
}

/**
 * Makes every link that Livery renders use your router's link component.
 * Without it, links are plain `<a>` elements and navigation reloads the page.
 *
 * **Use** once, near the root of an app that has a client-side router.
 *
 * - Next.js: pass `Link` from `next/link`, in a file that starts with `"use client"`.
 * - React Router: pass a wrapper that maps `href` to `to`.
 */
export function LinkProvider({ component, children }: LinkProviderProps) {
  return <LinkContext value={component}>{children}</LinkContext>;
}

/** The link component set by `LinkProvider`, or `"a"`. */
export function useLink() {
  return React.use(LinkContext);
}
