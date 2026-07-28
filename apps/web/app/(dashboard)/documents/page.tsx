"use client";

import { useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Panel } from "@/components/ui/Panel";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge, type StatusTone } from "@/components/ui/StatusBadge";
import { SearchIcon, TrashIcon, UploadIcon } from "@/components/layout/icons";
import { deleteDocument, fetchDocuments, uploadDocument } from "@/lib/documents/api";
import { validateUpload } from "@/lib/documents/validateUpload";
import { useDocumentsRealtime } from "@/lib/documents/useDocumentsRealtime";
import { formatDate } from "@/lib/utils/format";
import type { DocumentStatus, DocumentSummary } from "@ragscope/shared-types";

const statusTone: Record<DocumentStatus, StatusTone> = {
  ready: "success",
  processing: "pending",
  failed: "error",
};

const ACCEPTED_EXTENSIONS = ".pdf,.txt,.md";

/**
 * Poll while any document is still `processing`. Supabase Realtime
 * (`useDocumentsRealtime`) is the fast path for status flips when the
 * `documents` table is in the `supabase_realtime` publication (see
 * `infra/supabase/migrations/003_realtime_documents.sql`); this interval
 * keeps the UI self-healing even if Realtime isn't enabled yet or the
 * channel is subscribed but not delivering events.
 */
const PROCESSING_POLL_FALLBACK_MS = 3000;

export default function DocumentsPage() {
  const [query, setQuery] = useState("");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  // Keep the Realtime subscription mounted for instant cache updates.
  useDocumentsRealtime(queryClient);

  const documentsQuery = useQuery({
    queryKey: ["documents"],
    queryFn: fetchDocuments,
    // Ingestion runs as a FastAPI background task (blueprint §10) and
    // status flips are pushed live via `useDocumentsRealtime`, so polling
    // is only a fallback: skip it once the Realtime channel is connected,
    // and only poll while something is actually "processing".
    refetchInterval: (query) => {
      const hasProcessing = query.state.data?.some((doc) => doc.status === "processing");
      if (!hasProcessing) return false;
      // Always poll while something is processing. Realtime is the fast
      // path when the table is in `supabase_realtime`, but the channel can
      // report `SUBSCRIBED` even before that publication is configured —
      // in that case events never arrive and disabling the poll left the
      // UI stuck until a manual refresh.
      return PROCESSING_POLL_FALLBACK_MS;
    },
  });

  const uploadMutation = useMutation({
    mutationFn: uploadDocument,
    onSuccess: (document) => {
      setUploadError(null);
      queryClient.setQueryData<DocumentSummary[]>(["documents"], (current) => [
        document,
        ...(current ?? []),
      ]);
    },
    onError: (error: Error) => setUploadError(error.message),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteDocument,
    onSuccess: (_result, deletedId) => {
      queryClient.setQueryData<DocumentSummary[]>(["documents"], (current) =>
        (current ?? []).filter((doc) => doc.id !== deletedId)
      );
      setPendingDeleteId(null);
    },
  });

  const documents = useMemo(() => documentsQuery.data ?? [], [documentsQuery.data]);
  const filteredDocuments = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return documents;
    return documents.filter((doc) => doc.title.toLowerCase().includes(term));
  }, [documents, query]);

  const documentPendingDelete = documents.find((doc) => doc.id === pendingDeleteId) ?? null;

  function handleFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const validation = validateUpload(file);
    if (!validation.ok) {
      setUploadError(validation.message);
      return;
    }

    setUploadError(null);
    uploadMutation.mutate(file);
  }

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
        <div className="flex flex-col items-end gap-1.5">
          <Button
            leadingIcon={<UploadIcon className="h-4 w-4" />}
            isLoading={uploadMutation.isPending}
            onClick={() => fileInputRef.current?.click()}
          >
            Upload document
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_EXTENSIONS}
            className="hidden"
            onChange={handleFileSelected}
          />
          <p className="font-mono text-[10px] uppercase tracking-wide text-text-muted">
            PDF, TXT, MD · max 10MB
          </p>
        </div>
      </div>

      {uploadError ? (
        <p
          role="alert"
          className="rounded-md border border-status-error/40 bg-status-error/10 px-3 py-2 text-sm text-status-error"
        >
          {uploadError}
        </p>
      ) : null}

      {documentsQuery.isError ? (
        <p
          role="alert"
          className="rounded-md border border-status-error/40 bg-status-error/10 px-3 py-2 text-sm text-status-error"
        >
          {documentsQuery.error instanceof Error
            ? documentsQuery.error.message
            : "Failed to load documents."}
        </p>
      ) : null}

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
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredDocuments.map((doc) => (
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
                <td className="px-4 py-3 text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${doc.title}`}
                    onClick={() => setPendingDeleteId(doc.id)}
                  >
                    <TrashIcon className="h-4 w-4" />
                  </Button>
                </td>
              </tr>
            ))}
            {!documentsQuery.isLoading && filteredDocuments.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-text-muted">
                  {documents.length === 0
                    ? "No documents yet. Upload a PDF, TXT, or MD file to get started."
                    : `No documents match "${query}".`}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </Panel>

      <Modal
        open={documentPendingDelete !== null}
        onClose={() => setPendingDeleteId(null)}
        title="Delete document"
        description={
          documentPendingDelete
            ? `This removes "${documentPendingDelete.title}" and all of its chunks. This can't be undone.`
            : undefined
        }
      >
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setPendingDeleteId(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            isLoading={deleteMutation.isPending}
            onClick={() => pendingDeleteId && deleteMutation.mutate(pendingDeleteId)}
          >
            Delete
          </Button>
        </div>
      </Modal>
    </div>
  );
}
