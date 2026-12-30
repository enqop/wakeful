import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import type * as React from "react";
import { cn } from "../lib/cn";

const tones = {
  info: { icon: Info, box: "bg-info-soft", mark: "text-info-text" },
  success: { icon: CircleCheck, box: "bg-success-soft", mark: "text-success-text" },
  warning: { icon: TriangleAlert, box: "bg-warning-soft", mark: "text-warning-text" },
  destructive: { icon: CircleAlert, box: "bg-destructive-soft", mark: "text-destructive-text" },
};

export interface AlertProps extends Omit<React.ComponentProps<"div">, "title"> {
  /** @default "info" */
  tone?: keyof typeof tones;
  /** What happened, in one sentence. */
  title: React.ReactNode;
  /** One way forward: a `Button` with `size="sm"` or a link. */
  action?: React.ReactNode;
  /** Replaces the tone's icon. */
  icon?: React.ReactNode;
}

/**
 * A message that stays on the page until its cause is gone.
 *
 * **Use** to say what happened and what to do next, right above the part of the page it is
 * about. `destructive` alerts are announced to screen readers as soon as they appear.
 *
 * **Avoid** it to confirm something the reader just did: use `toast`. For one wrong field use
 * the `error` of `Field`.
 */
export function Alert({ tone = "info", title, action, icon, className, children, ...props }: AlertProps) {
  const { icon: Icon, box, mark } = tones[tone];
  return (
    <div
      role={tone === "destructive" ? "alert" : "status"}
      className={cn(
        "flex flex-wrap items-start gap-x-3 gap-y-2 rounded-field px-4 py-3.5 text-foreground",
        box,
        className,
      )}
      {...props}
    >
      <span aria-hidden className={cn("mt-0.5 shrink-0 [&_svg]:size-4.5", mark)}>
        {icon ?? <Icon />}
      </span>
      <div className="min-w-48 flex-1">
        <p className="type-label">{title}</p>
        {children && <div className="type-small mt-1">{children}</div>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2 self-center">{action}</div>}
    </div>
  );
}
