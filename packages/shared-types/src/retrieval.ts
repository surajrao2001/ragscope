import { z } from "zod";

/**
 * A single retrieved chunk citation, as embedded in the `chunks` field of a
 * `pipeline.stage` SSE event for the `retrieve` stage. Wire shape matches
 * FastAPI `RetrievedChunkPayload` (snake_case). `document_title` is optional
 * enrichment for the inspector UI and may be joined client-side.
 */
export const RetrievedChunkSchema = z.object({
  chunk_id: z.string().min(1),
  document_id: z.string().min(1),
  chunk_index: z.number().int().nonnegative(),
  content: z.string(),
  score: z.number(),
  document_title: z.string().optional(),
});
export type RetrievedChunk = z.infer<typeof RetrievedChunkSchema>;
