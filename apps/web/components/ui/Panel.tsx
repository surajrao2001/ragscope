import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export interface PanelProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  title?: ReactNode;
  eyebrow?: string;
  actions?: ReactNode;
  bodyClassName?: string;
  noPadding?: boolean;
}

/**
 * The one structural "container" primitive in the kit. Deliberately not a
 * generic drop-shadow "Card" — flat panel with a hairline border and a
 * mono eyebrow label, meant to read as an instrument bezel rather than a
 * dashboard card.
 */
export function Panel({
  title,
  eyebrow,
  actions,
  bodyClassName,
  noPadding = false,
  className,
  children,
  ...props
}: PanelProps) {
  const hasHeader = Boolean(title || eyebrow || actions);

  return (
    <div
      className={cn(
        "flex flex-col rounded-lg border border-border-subtle bg-bg-panel",
        className
      )}
      {...props}
    >
      {hasHeader ? (
        <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-4 py-3">
          <div className="min-w-0">
            {eyebrow ? (
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">
                {eyebrow}
              </p>
            ) : null}
            {title ? (
              <div className="truncate text-sm font-medium text-text-primary">{title}</div>
            ) : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      <div className={cn(noPadding ? "" : "p-4", "flex-1 min-h-0", bodyClassName)}>{children}</div>
    </div>
  );
}
