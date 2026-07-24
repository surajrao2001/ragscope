"use client";

import dynamic from "next/dynamic";
import { useMemo } from "react";
import { usePipelineStore } from "@/lib/store/pipelineStore";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/Tabs";
import { mockContextPayload } from "@/lib/mock/pipeline";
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
  const chunks = usePipelineStore((state) => state.chunks);
  const connection = usePipelineStore((state) => state.connection);

  const payload = useMemo(() => {
    if (chunks.length > 0) {
      return {
        ...mockContextPayload,
        chunks: chunks.map((chunk) => ({
          id: chunk.id,
          document_id: chunk.documentId,
          document_title: chunk.documentTitle,
          chunk_index: chunk.chunkIndex,
          score: chunk.score,
          content: chunk.content,
        })),
      };
    }
    return mockContextPayload;
  }, [chunks]);

  const displayedChunks = chunks.length > 0 ? chunks : [];

  return (
    <Tabs defaultValue="json" className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border-subtle px-4 py-2.5">
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">
          context inspector
        </span>
        <TabsList>
          <TabsTrigger value="json">JSON</TabsTrigger>
          <TabsTrigger value="chunks">Chunks</TabsTrigger>
          <TabsTrigger value="prompt">Prompt</TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="json" className="min-h-0 flex-1">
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
      </TabsContent>

      <TabsContent value="chunks" className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {(displayedChunks.length > 0 ? displayedChunks : mockContextPayload.chunks.map((c) => ({
          id: c.id,
          documentId: c.document_id,
          documentTitle: c.document_title,
          chunkIndex: c.chunk_index,
          score: c.score,
          content: c.content,
        }))).map((chunk) => (
          <div key={chunk.id} className="mb-3 rounded-md border border-border-subtle bg-bg-inset p-3 last:mb-0">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-mono text-xs text-text-secondary">
                {chunk.documentTitle}
                <span className="text-text-muted">#{chunk.chunkIndex}</span>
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
        ))}
      </TabsContent>

      <TabsContent value="prompt" className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <pre
          className={cn(
            "whitespace-pre-wrap rounded-md border border-border-subtle bg-bg-inset p-3 font-mono text-xs leading-relaxed text-text-secondary"
          )}
        >
          {mockContextPayload.system_prompt}
        </pre>
        <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">
          connection: {connection}
        </p>
      </TabsContent>
    </Tabs>
  );
}
