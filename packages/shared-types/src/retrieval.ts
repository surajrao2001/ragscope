import { z } from "zod";

/**
 * A single retrieved chunk citation, as embedded in the `chunks` field of a
 * `pipeline.stage` SSE event for the `retrieve` stage. Derived from
 * `document_chunks` plus the similarity `score` computed at query time
 * (not persisted on the chunk row itself).
 */
export const RetrievedChunkSchema = z.object({
  id: z.string().uuid(),
  document_id: z.string().uuid(),
  chunk_index: z.number().int().nonnegative(),
  content: z.string(),
  score: z.number(),
});
export type RetrievedChunk = z.infer<typeof RetrievedChunkSchema>;
