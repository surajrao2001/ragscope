import { cn } from "@/lib/utils/cn";

export interface WordmarkProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  showTagline?: boolean;
}

const sizeClasses = {
  sm: "text-base",
  md: "text-xl",
  lg: "text-4xl md:text-5xl",
} as const;

/**
 * Brand mark: "RAGScope" set in the mono face with a live signal dot —
 * the one recurring visual motif (a small pulsing/status dot) that ties the
 * brand identity directly to what the product does (pipeline status).
 */
export function Wordmark({ className, size = "md", showTagline = false }: WordmarkProps) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span className="relative flex h-2.5 w-2.5 shrink-0">
        <span className="absolute inline-flex h-full w-full animate-pulse-ring rounded-full bg-signal-400 opacity-75" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-signal-400" />
      </span>
      <span className="flex flex-col leading-none">
        <span className={cn("font-mono font-semibold tracking-tight text-text-primary", sizeClasses[size])}>
          RAG<span className="text-signal-400">Scope</span>
        </span>
        {showTagline ? (
          <span className="mt-1 font-mono text-[10px] uppercase tracking-[0.28em] text-text-muted">
            Pipeline Observatory
          </span>
        ) : null}
      </span>
    </div>
  );
}
