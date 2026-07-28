/** Supabase Storage bucket holding raw uploaded documents (blueprint §10, §13). */
export const DOCUMENTS_BUCKET = "documents";

/** How long a signed download URL handed to the rag-engine stays valid. */
export const INGEST_SIGNED_URL_TTL_SECONDS = 300;

/**
 * Storage object keys reject some characters browsers happily put in
 * filenames (e.g. `#`, `?`); normalize to a safe subset instead of
 * rejecting the upload outright. The original filename is preserved as
 * the `documents.title` DB value -- only the storage key is sanitized.
 */
export function sanitizeStorageFilename(filename: string): string {
  const sanitized = filename.trim().replace(/[^A-Za-z0-9._-]/g, "_");
  return sanitized || "upload";
}

/**
 * Object keys follow `{user_id}/{document_id}/{filename}` so ownership is
 * enforceable from the path alone via RLS (see
 * infra/supabase/migrations/002_document_storage.sql) -- no separate
 * ownership lookup table needed.
 */
export function buildStoragePath(userId: string, documentId: string, filename: string): string {
  return `${userId}/${documentId}/${sanitizeStorageFilename(filename)}`;
}
