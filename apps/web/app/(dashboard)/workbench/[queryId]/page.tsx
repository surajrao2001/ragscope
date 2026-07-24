"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { Panel } from "@/components/ui/Panel";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PipelineCanvas } from "@/components/canvas/PipelineCanvas";
import { TokenStreamView } from "@/components/stream/TokenStreamView";
import { ContextInspector } from "@/components/inspector/ContextInspector";
import { usePipelineStore } from "@/lib/store/pipelineStore";
import { runDemoPipeline } from "@/lib/mock/runDemoPipeline";

export default function WorkbenchPage() {
  const params = useParams<{ queryId: string }>();
  const connection = usePipelineStore((state) => state.connection);
  const reset = usePipelineStore((state) => state.reset);
  const cancelRef = useRef<(() => void) | null>(null);

  const [prompt] = useState("How does the workbench store and search embeddings?");

  useEffect(() => () => cancelRef.current?.(), []);

  function handleRun() {
    cancelRef.current?.();
    cancelRef.current = runDemoPipeline();
  }

  function handleReset() {
    cancelRef.current?.();
    reset();
  }

  const isRunning = connection === "connecting" || connection === "streaming";

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-4 py-3 md:px-6">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">
            query · {params.queryId}
          </p>
          <p className="mt-0.5 truncate text-sm font-medium text-text-primary">{prompt}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge
            tone={
              connection === "error"
                ? "error"
                : connection === "done"
                  ? "success"
                  : isRunning
                    ? "active"
                    : "neutral"
            }
            label={connection}
            animated
          />
          <Button variant="ghost" size="sm" onClick={handleReset} disabled={connection === "idle"}>
            Reset
          </Button>
          <Button size="sm" onClick={handleRun} isLoading={isRunning}>
            {isRunning ? "Running" : "Run demo query"}
          </Button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,3fr)_minmax(0,2fr)] gap-3 p-3 md:p-4">
        <Panel eyebrow="pipeline canvas" title="embed → retrieve → assemble_context → generate" noPadding className="min-h-0">
          <PipelineCanvas />
        </Panel>

        <div className="grid min-h-0 grid-cols-1 gap-3 lg:grid-cols-2">
          <Panel noPadding className="min-h-0">
            <TokenStreamView />
          </Panel>
          <Panel noPadding className="min-h-0">
            <ContextInspector />
          </Panel>
        </div>
      </div>
    </div>
  );
}
