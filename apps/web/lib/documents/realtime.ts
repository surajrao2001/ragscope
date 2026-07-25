import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import type { DocumentSourceType, DocumentStatus, DocumentSummary } from "@ragscope/shared-types";

/** Shape of a `documents` row as delivered by a `postgres_changes` event (see `001_initial.sql`). */
export interface DocumentRealtimeRow {
  id: string;
  title: string;
  source_type: DocumentSourceType;
  status: DocumentStatus;
  created_at: string;
}

export type DocumentChangePayload = RealtimePostgresChangesPayload<DocumentRealtimeRow>;

/**
 * Folds one Supabase Realtime `postgres_changes` event for `documents`
 * into the cached `DocumentSummary[]` list (blueprint §10, §21) -- pulled
 * out as a pure function so the INSERT/UPDATE/DELETE merge logic is
 * unit-testable without a live Realtime channel.
 *
 * `chunkCount` isn't a column on `documents` itself (it's derived from a
 * `document_chunks(count)` join in the REST list query), so it's carried
 * over from the existing cache entry rather than reset to 0 on every
 * event; the caller is responsible for reconciling it with a background
 * refetch once a document leaves `processing`.
 */
export function applyDocumentRealtimeEvent(
  documents: DocumentSummary[],
  payload: DocumentChangePayload
): DocumentSummary[] {
  if (payload.eventType === "DELETE") {
    const deletedId = (payload.old as { id?: string }).id;
    if (!deletedId) return documents;
    return documents.filter((doc) => doc.id !== deletedId);
  }

  const row = payload.new;
  if (!row?.id) return documents;

  const existing = documents.find((doc) => doc.id === row.id);
  const summary: DocumentSummary = {
    id: row.id,
    title: row.title,
    sourceType: row.source_type,
    status: row.status,
    chunkCount: existing?.chunkCount ?? 0,
    createdAt: row.created_at,
  };

  if (!existing) {
    // An UPDATE for a row this client hasn't seen yet (e.g. it mounted
    // after the insert) isn't actionable without the rest of the fields
    // a fresh GET would provide -- let the next refetch pick it up.
    return payload.eventType === "INSERT" ? [summary, ...documents] : documents;
  }

  return documents.map((doc) => (doc.id === row.id ? { ...doc, ...summary } : doc));
}
