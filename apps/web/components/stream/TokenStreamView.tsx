"use client";

import { useEffect, useRef } from "react";
import { usePipelineStore, type ConnectionState } from "@/lib/store/pipelineStore";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { MarkdownContent } from "@/components/ui/MarkdownContent";
import { cn } from "@/lib/utils/cn";

const connectionCopy: Record<
  ConnectionState,
  { label: string; tone: "neutral" | "active" | "success" | "error" | "pending" }
> = {
  idle: { label: "idle", tone: "neutral" },
  connecting: { label: "connecting", tone: "pending" },
  streaming: { label: "streaming", tone: "active" },
  done: { label: "done", tone: "success" },
  error: { label: "error", tone: "error" },
};

export function TokenStreamView() {
  const connection = usePipelineStore((state) => state.connection);
  const tokens = usePipelineStore((state) => state.tokens);
  const errorMessage = usePipelineStore((state) => state.errorMessage);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [tokens.length]);

  const meta = connectionCopy[connection];
  const text = tokens.join("");

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border-subtle px-4 py-2.5">
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">
          token stream
        </span>
        <StatusBadge tone={meta.tone === "neutral" ? "neutral" : meta.tone} label={meta.label} animated />
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4">
        {connection === "idle" && tokens.length === 0 ? (
          <p className="font-mono text-sm text-text-muted">
            &gt; awaiting query — run the demo pipeline to see tokens stream in live.
          </p>
        ) : (
          <div className="relative">
            <MarkdownContent>{text || " "}</MarkdownContent>
            {connection === "streaming" ? (
              <span
                aria-hidden
                className="ml-0.5 inline-block h-4 w-[7px] translate-y-[2px] animate-caret-blink bg-status-active align-middle"
              />
            ) : null}
          </div>
        )}

        {connection === "error" && errorMessage ? (
          <p
            className={cn(
              "mt-3 rounded-md border border-status-error/40 bg-status-error/10 px-3 py-2 font-mono text-xs text-status-error"
            )}
          >
            pipeline.error — {errorMessage}
          </p>
        ) : null}
      </div>
    </div>
  );
}
