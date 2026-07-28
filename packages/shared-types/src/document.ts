import { z } from "zod";

/** Mirrors the `source_type` check constraint on the `documents` table. */
export const DocumentSourceTypeSchema = z.enum(["pdf", "txt", "md", "url"]);
export type DocumentSourceType = z.infer<typeof DocumentSourceTypeSchema>;

/** Mirrors the `status` check constraint on the `documents` table. */
export const DocumentStatusSchema = z.enum(["processing", "ready", "failed"]);
export type DocumentStatus = z.infer<typeof DocumentStatusSchema>;

/** Mirrors `documents` (see infra/supabase/migrations/001_initial.sql). */
export const DocumentSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  title: z.string().min(1),
  source_type: DocumentSourceTypeSchema,
  storage_path: z.string().min(1),
  status: DocumentStatusSchema,
  created_at: z.string().datetime({ offset: true }),
});
export type Document = z.infer<typeof DocumentSchema>;

/**
 * Mirrors `document_chunks`. `embedding` is the `vector(1536)` column
 * (OpenAI `text-embedding-3-small`), represented as a plain number array
 * at the JS boundary — pgvector itself owns the storage format.
 */
export const DocumentChunkSchema = z.object({
  id: z.string().uuid(),
  document_id: z.string().uuid(),
  chunk_index: z.number().int().nonnegative(),
  content: z.string().min(1),
  token_count: z.number().int().nonnegative(),
  embedding: z.array(z.number()).length(1536),
  created_at: z.string().datetime({ offset: true }),
});
export type DocumentChunk = z.infer<typeof DocumentChunkSchema>;

/**
 * BFF list-row DTO for the documents dashboard (not a 1:1 DB row — includes
 * derived `chunkCount` and uses camelCase for the Next.js JSON surface).
 */
export const DocumentSummarySchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  sourceType: DocumentSourceTypeSchema,
  status: DocumentStatusSchema,
  chunkCount: z.number().int().nonnegative(),
  createdAt: z.string().min(1),
});
export type DocumentSummary = z.infer<typeof DocumentSummarySchema>;

/**
 * File types accepted for direct upload (blueprint §10, §13). `url`
 * documents are a distinct, not-yet-implemented ingestion path and are
 * deliberately excluded from the upload allow-list.
 */
export const UPLOADABLE_SOURCE_TYPES = ["pdf", "txt", "md"] as const;
export type UploadableSourceType = (typeof UPLOADABLE_SOURCE_TYPES)[number];

/** Upload size ceiling enforced by the Next.js BFF before anything touches Storage (blueprint §13). */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
