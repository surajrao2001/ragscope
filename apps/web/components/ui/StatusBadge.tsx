import { cn } from "@/lib/utils/cn";

export type StatusTone = "pending" | "active" | "success" | "error" | "neutral";

export interface StatusBadgeProps {
  tone: StatusTone;
  label: string;
  className?: string;
  animated?: boolean;
}

const toneDotClasses: Record<StatusTone, string> = {
  pending: "bg-status-pending",
  active: "bg-status-active",
  success: "bg-status-success",
  error: "bg-status-error",
  neutral: "bg-text-muted",
};

const toneTextClasses: Record<StatusTone, string> = {
  pending: "text-status-pending",
  active: "text-status-active",
  success: "text-status-success",
  error: "text-status-error",
  neutral: "text-text-muted",
};

export function StatusBadge({ tone, label, className, animated = false }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-bg-inset px-2 py-0.5",
        "font-mono text-[10px] uppercase tracking-[0.08em]",
        toneTextClasses[tone],
        className
      )}
    >
      <span className="relative flex h-1.5 w-1.5">
        {animated && tone === "active" ? (
          <span
            className={cn("absolute inline-flex h-full w-full rounded-full opacity-75 animate-pulse-ring", toneDotClasses[tone])}
          />
        ) : null}
        <span className={cn("relative inline-flex h-1.5 w-1.5 rounded-full", toneDotClasses[tone])} />
      </span>
      {label}
    </span>
  );
}
