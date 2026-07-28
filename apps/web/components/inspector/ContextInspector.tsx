"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { usePipelineStore } from "@/lib/store/pipelineStore";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/Tabs";
import { Button } from "@/components/ui/Button";
import {
  buildAssembledPromptView,
  buildInspectorPayload,
} from "@/lib/inspector/buildInspectorPayload";
import { MarkdownContent } from "@/components/ui/MarkdownContent";
import { copyMarkdown, downloadMarkdown } from "@/lib/markdown/exportMarkdown";
import { cn } from "@/lib/utils/cn";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center font-mono text-xs text-text-muted">
      loading editor…
    </div>
  ),
});

export function ContextInspector() {
  const connection = usePipelineStore((state) => state.connection);
  const mode = usePipelineStore((state) => state.mode);
  const prompt = usePipelineStore((state) => state.prompt);
  const queryId = usePipelineStore((state) => state.queryId);
  const totalLatencyMs = usePipelineStore((state) => state.totalLatencyMs);
  const chunks = usePipelineStore((state) => state.chunks);
  const assembled = usePipelineStore((state) => state.assembled);
  const stages = usePipelineStore((state) => state.stages);
  const errorMessage = usePipelineStore((state) => state.errorMessage);
  const [promptCopied, setPromptCopied] = useState(false);

  const payload = useMemo(
    () =>
      buildInspectorPayload({
        mode,
        connection,
        prompt,
        queryId,
        totalLatencyMs,
        chunks,
        assembled,
        stages,
        errorMessage,
      }),
    [
      mode,
      connection,
      prompt,
      queryId,
      totalLatencyMs,
      chunks,
      assembled,
      stages,
      errorMessage,
    ]
  );

  const promptView = useMemo(
    () => buildAssembledPromptView({ prompt, assembled }),
    [prompt, assembled]
  );

  useEffect(() => {
    if (!promptCopied) return;
    const timer = window.setTimeout(() => setPromptCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [promptCopied]);

  const lowConfidence = stages.assemble_context.lowConfidence === true;
  const hasRun = mode !== "idle" || chunks.length > 0 || assembled !== null;
  const canExportPrompt = Boolean(promptView.trim());

  async function handleCopyPrompt() {
    try {
      await copyMarkdown(promptView);
      setPromptCopied(true);
    } catch {
      setPromptCopied(false);
    }
  }

  function handleDownloadPrompt() {
    try {
      const id = queryId?.slice(0, 8) ?? "draft";
      downloadMarkdown(promptView, `ragscope-prompt-${id}.md`);
    } catch {
      // no-op when empty
    }
  }

  return (
    <Tabs defaultValue="json" className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border-subtle px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">
            context inspector
          </span>
          {lowConfidence ? (
            <span className="rounded border border-status-error/40 bg-status-error/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-status-error">
              low confidence
            </span>
          ) : null}
        </div>
        <TabsList>
          <TabsTrigger value="json">JSON</TabsTrigger>
          <TabsTrigger value="chunks">Chunks</TabsTrigger>
          <TabsTrigger value="prompt">Prompt</TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="json" className="min-h-0 flex-1">
        {!hasRun ? (
          <EmptyState message="awaiting query — run a live query or the demo to populate the inspector." />
        ) : (
          <MonacoEditor
            height="100%"
            language="json"
            theme="vs-dark"
            value={JSON.stringify(payload, null, 2)}
            options={{
              readOnly: true,
              minimap: { enabled: false },
              fontFamily: "var(--font-jetbrains-mono), monospace",
              fontSize: 12.5,
              lineNumbers: "on",
              scrollBeyondLastLine: false,
              renderLineHighlight: "none",
              padding: { top: 12 },
            }}
          />
        )}
      </TabsContent>

      <TabsContent value="chunks" className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {!hasRun ? (
          <EmptyState message="no retrieved chunks yet." />
        ) : chunks.length === 0 ? (
          <EmptyState message="retrieval returned no chunks for this run." />
        ) : (
          chunks.map((chunk) => (
            <div
              key={chunk.chunk_id}
              className="mb-3 rounded-md border border-border-subtle bg-bg-inset p-3 last:mb-0"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-xs text-text-secondary">
                  {chunk.document_title ?? chunk.document_id}
                  <span className="text-text-muted">#{chunk.chunk_index}</span>
                </span>
                <span className="shrink-0 font-mono text-xs text-signal-400">
                  {(chunk.score * 100).toFixed(1)}%
                </span>
              </div>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className="h-full rounded-full bg-signal-500"
                  style={{ width: `${Math.min(chunk.score, 1) * 100}%` }}
                />
              </div>
              <p className="mt-2 text-xs leading-relaxed text-text-secondary">{chunk.content}</p>
            </div>
          ))
        )}
      </TabsContent>

      <TabsContent value="prompt" className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {!hasRun || !promptView ? (
          <EmptyState message="assembled prompt appears after context assembly succeeds." />
        ) : (
          <>
            <div className="mb-2 flex justify-end gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!canExportPrompt}
                onClick={() => void handleCopyPrompt()}
                aria-label="Copy assembled prompt as markdown"
              >
                {promptCopied ? "Copied" : "Copy MD"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!canExportPrompt}
                onClick={handleDownloadPrompt}
                aria-label="Download assembled prompt as markdown"
              >
                Download .md
              </Button>
            </div>
            <div
              className={cn(
                "rounded-md border border-border-subtle bg-bg-inset p-3 text-text-secondary"
              )}
            >
              <MarkdownContent compact>{promptView}</MarkdownContent>
            </div>
          </>
        )}
        <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">
          {mode} · {connection}
          {assembled?.assembledContextTokens != null
            ? ` · ~${assembled.assembledContextTokens} context tokens`
            : ""}
        </p>
      </TabsContent>
    </Tabs>
  );
}

function EmptyState({ message }: { message: string }) {
  return <p className="px-4 py-6 font-mono text-sm text-text-muted">&gt; {message}</p>;
}
