"use client";

import { Menu } from "lucide-react";
import * as React from "react";
import { cn } from "../lib/cn";
import { IconButton } from "./icon-button";
import { useLink } from "./provider";
import { Sheet, SheetContent, SheetTrigger } from "./sheet";

export interface NavLink {
  label: string;
  href: string;
  icon?: React.ReactNode;
  /** A count or a `Badge` at the end. Shown in `AppShell`. */
  badge?: React.ReactNode;
}

/** Whether `href` is the page at `path`, or a parent of it. */
export function isCurrent(href: string, path: string | undefined) {
  if (path === undefined) return false;
  if (href === path) return true;
  return href !== "/" && path.startsWith(`${href}/`);
}

export interface SiteHeaderProps extends Omit<React.ComponentProps<"header">, "children"> {
  /** The product's name or logo. It links to `homeHref`. */
  brand: React.ReactNode;
  /** @default "/" */
  homeHref?: string;
  /** Up to about six destinations. */
  nav?: NavLink[];
  /** The address of the current page, such as `usePathname()`. Marks its link. */
  currentPath?: string;
  /** Buttons at the end: sign in, `ColorModeButton`. */
  actions?: React.ReactNode;
}

/**
 * The bar at the top of a website: the name, the main pages and one or two actions. On a phone
 * the links move into a sheet.
 *
 * **Use** for public sites, documentation and learning platforms.
 *
 * **Avoid** it for tools people work in all day: `AppShell` leaves more room for the work.
 */
export function SiteHeader({
  brand,
  homeHref = "/",
  nav = [],
  currentPath,
  actions,
  className,
  ...props
}: SiteHeaderProps) {
  const Link = useLink();
  const [open, setOpen] = React.useState(false);
  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-separator border-b bg-background/85 backdrop-blur-lg",
        className,
      )}
      {...props}
    >
      <div className="page flex h-16 items-center gap-6">
        <Link href={homeHref} className="type-subheading shrink-0 rounded-sm text-inherit no-underline">
          {brand}
        </Link>
        <nav aria-label="Main" className="ms-auto hidden md:block">
          <ul className="hold-list flex items-center gap-0.5">
            {nav.map((item) => {
              const current = isCurrent(item.href, currentPath);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={current ? "page" : undefined}
                    className="flex h-8.5 items-center rounded-control px-3 text-ui text-muted-foreground no-underline transition-colors duration-(--duration-fast) hover:bg-accent hover:text-foreground aria-[current]:hold aria-[current]:font-medium aria-[current]:hover:bg-transparent aria-[current]:hover:text-(--hold-foreground)"
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className={cn("ms-auto flex items-center gap-1.5 md:ms-0", !actions && "md:hidden")}>
          {actions}
          {nav.length > 0 && (
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger
                render={<IconButton label="Menu" icon={<Menu />} tooltip={false} className="md:hidden" />}
              />
              <SheetContent title="Menu">
                <nav aria-label="Main">
                  <ul className="-mx-2 flex flex-col gap-1">
                    {nav.map((item) => (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setOpen(false)}
                          aria-current={isCurrent(item.href, currentPath) ? "page" : undefined}
                          className="type-subheading flex min-h-12 items-center rounded-item px-3 text-inherit no-underline aria-[current]:hold"
                        >
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              </SheetContent>
            </Sheet>
          )}
        </div>
      </div>
    </header>
  );
}
