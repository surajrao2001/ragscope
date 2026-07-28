"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Panel } from "@/components/ui/Panel";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PipelineCanvas } from "@/components/canvas/PipelineCanvas";
import { TokenStreamView } from "@/components/stream/TokenStreamView";
import { ContextInspector } from "@/components/inspector/ContextInspector";
import { usePipelineStore } from "@/lib/store/pipelineStore";
import { runDemoPipeline } from "@/lib/mock/runDemoPipeline";
import { runPipelineStream } from "@/lib/query/runPipelineStream";
import { fetchDocuments } from "@/lib/documents/api";

const DEFAULT_PROMPT = "How does the workbench store and search embeddings?";

export default function WorkbenchPage() {
  const params = useParams<{ queryId: string }>();
  const connection = usePipelineStore((state) => state.connection);
  const reset = usePipelineStore((state) => state.reset);
  const cancelRef = useRef<(() => void) | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);
  const [documentId, setDocumentId] = useState("");

  // Scoping a query to one document is optional (blueprint §8 — `document_id`
  // is nullable on both the SSE request and the `queries` row), so a failed
  // fetch here just means the picker falls back to "All documents" instead
  // of blocking the page.
  const documentsQuery = useQuery({
    queryKey: ["documents"],
    queryFn: fetchDocuments,
    staleTime: 30_000,
  });
  const readyDocuments = (documentsQuery.data ?? []).filter((doc) => doc.status === "ready");

  useEffect(
    () => () => {
      cancelRef.current?.();
      abortRef.current?.abort();
    },
    []
  );

  function stopCurrentRun() {
    cancelRef.current?.();
    cancelRef.current = null;
    abortRef.current?.abort();
    abortRef.current = null;
  }

  function handleRunQuery() {
    if (!prompt.trim()) return;
    stopCurrentRun();
    const controller = new AbortController();
    abortRef.current = controller;
    void runPipelineStream({ prompt, documentId: documentId || null, signal: controller.signal });
  }

  function handleRunDemo() {
    stopCurrentRun();
    cancelRef.current = runDemoPipeline();
  }

  function handleReset() {
    stopCurrentRun();
    reset();
  }

  const isRunning = connection === "connecting" || connection === "streaming";

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-4 py-3 md:px-6">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">
            query · {params.queryId}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <input
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              disabled={isRunning}
              placeholder="Ask something about your documents…"
              aria-label="Query prompt"
              className="min-w-60 flex-1 rounded-md border border-border-default bg-bg-inset px-3 py-1.5 text-sm text-text-primary placeholder:text-text-muted transition-colors focus:border-signal-500 focus:outline-none focus:ring-2 focus:ring-signal-400/50 disabled:opacity-60"
            />
            <select
              value={documentId}
              onChange={(event) => setDocumentId(event.target.value)}
              disabled={isRunning}
              aria-label="Scope to document"
              className="rounded-md border border-border-default bg-bg-inset px-2 py-1.5 text-xs text-text-secondary transition-colors focus:border-signal-500 focus:outline-none focus:ring-2 focus:ring-signal-400/50 disabled:opacity-60"
            >
              <option value="">All documents</option>
              {readyDocuments.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title}
                </option>
              ))}
            </select>
          </div>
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
          <Button variant="outline" size="sm" onClick={handleRunDemo} disabled={isRunning}>
            Run demo
          </Button>
          <Button size="sm" onClick={handleRunQuery} isLoading={isRunning} disabled={!prompt.trim()}>
            {isRunning ? "Running" : "Run query"}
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
