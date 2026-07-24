"use client";

import { useMemo, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Button } from "@/components/ui/Button";
import { StatusBadge, type StatusTone } from "@/components/ui/StatusBadge";
import { SearchIcon, UploadIcon } from "@/components/layout/icons";
import { mockDocuments } from "@/lib/mock/pipeline";
import { formatDate } from "@/lib/utils/format";
import type { DocumentStatus } from "@ragscope/shared-types";

const statusTone: Record<DocumentStatus, StatusTone> = {
  ready: "success",
  processing: "pending",
  failed: "error",
};

export default function DocumentsPage() {
  const [query, setQuery] = useState("");

  const documents = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return mockDocuments;
    return mockDocuments.filter((doc) => doc.title.toLowerCase().includes(term));
  }, [query]);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">
            corpus
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-text-primary">Documents</h1>
          <p className="mt-1 text-sm text-text-secondary">
            Source material chunked, embedded, and ready for retrieval.
          </p>
        </div>
        <Button leadingIcon={<UploadIcon className="h-4 w-4" />} disabled title="Upload lands on feature/document-ingestion">
          Upload document
        </Button>
      </div>

      <div className="relative max-w-sm">
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search documents…"
          className="w-full rounded-md border border-border-default bg-bg-inset py-2 pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:border-signal-500 focus:outline-none focus:ring-2 focus:ring-signal-400/50"
        />
      </div>

      <Panel noPadding>
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border-subtle text-xs uppercase tracking-wide text-text-muted">
              <th className="px-4 py-3 font-medium">Title</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Chunks</th>
              <th className="px-4 py-3 font-medium">Created</th>
            </tr>
          </thead>
          <tbody>
            {documents.map((doc) => (
              <tr key={doc.id} className="border-b border-border-subtle last:border-0 hover:bg-white/[0.02]">
                <td className="max-w-xs truncate px-4 py-3 font-medium text-text-primary">{doc.title}</td>
                <td className="px-4 py-3">
                  <span className="rounded border border-border-subtle bg-bg-inset px-1.5 py-0.5 font-mono text-[10px] uppercase text-text-secondary">
                    {doc.sourceType}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <StatusBadge tone={statusTone[doc.status]} label={doc.status} animated={doc.status === "processing"} />
                </td>
                <td className="px-4 py-3 font-mono text-text-secondary">{doc.chunkCount || "—"}</td>
                <td className="px-4 py-3 font-mono text-text-secondary">{formatDate(doc.createdAt)}</td>
              </tr>
            ))}
            {documents.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-sm text-text-muted">
                  No documents match &ldquo;{query}&rdquo;.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
