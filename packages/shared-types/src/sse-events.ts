import { z } from "zod";
import { PipelineStageSchema, PipelineEventStatusSchema } from "./query";
import { RetrievedChunkSchema } from "./retrieval";

/**
 * SSE event contract (FastAPI -> Next.js -> Browser), per blueprint section 8:
 *
 *   event: pipeline.stage   data: {"stage":"retrieve","status":"active"}
 *   event: pipeline.stage   data: {"stage":"retrieve","status":"success","latency_ms":142,"chunks":[...]}
 *   event: pipeline.token   data: {"token":"The"}
 *   event: pipeline.done    data: {"query_id":"...","total_latency_ms":1830}
 *   event: pipeline.error   data: {"stage":"generate","message":"..."}
 */
export const PIPELINE_EVENT_NAMES = [
  "pipeline.stage",
  "pipeline.token",
  "pipeline.done",
  "pipeline.error",
] as const;
export const PipelineEventNameSchema = z.enum(PIPELINE_EVENT_NAMES);
export type PipelineEventName = z.infer<typeof PipelineEventNameSchema>;

export const PipelineStageEventDataSchema = z.object({
  stage: PipelineStageSchema,
  status: PipelineEventStatusSchema,
  latency_ms: z.number().int().nonnegative().nullish(),
  chunks: z.array(RetrievedChunkSchema).nullish(),
  // Set on the `assemble_context` stage's success event when no retrieved
  // chunk clears `RETRIEVAL_MIN_SCORE` (mirrors `PipelineStageEvent.
  // low_confidence` in `services/rag-engine/app/events.py`) — a distinct
  // state (blueprint §21), not a generic `pipeline.error`.
  low_confidence: z.boolean().nullish(),
  // Assembled prompt context for the Monaco inspector (blueprint §8/§12).
  // Present on `assemble_context` success; omitted (or null) on other stages.
  // `.nullish()` is required because Pydantic `model_dump` emits JSON null
  // for unset optional fields — `.optional()` alone rejects those frames and
  // the client silently drops the retrieve/assemble events (empty chunks[]).
  context: z.string().nullish(),
  assembled_context_tokens: z.number().int().nonnegative().nullish(),
  system_prompt: z.string().nullish(),
  retrieval_min_score: z.number().nullish(),
  max_context_tokens: z.number().int().positive().nullish(),
  top_k: z.number().int().positive().nullish(),
});
export type PipelineStageEventData = z.infer<typeof PipelineStageEventDataSchema>;

export const PipelineTokenEventDataSchema = z.object({
  token: z.string(),
});
export type PipelineTokenEventData = z.infer<typeof PipelineTokenEventDataSchema>;

export const PipelineDoneEventDataSchema = z.object({
  query_id: z.string().uuid(),
  total_latency_ms: z.number().int().nonnegative(),
});
export type PipelineDoneEventData = z.infer<typeof PipelineDoneEventDataSchema>;

export const PipelineErrorEventDataSchema = z.object({
  stage: PipelineStageSchema,
  message: z.string().min(1),
});
export type PipelineErrorEventData = z.infer<typeof PipelineErrorEventDataSchema>;

/**
 * Discriminated union of every `pipeline.*` SSE event. Use this to validate
 * and narrow a parsed `{ event, data }` payload in one call, e.g.:
 *
 *   const parsed = PipelineSSEEventSchema.parse({ event, data });
 *   if (parsed.event === "pipeline.token") { ... } // data narrowed automatically
 */
export const PipelineSSEEventSchema = z.discriminatedUnion("event", [
  z.object({ event: z.literal("pipeline.stage"), data: PipelineStageEventDataSchema }),
  z.object({ event: z.literal("pipeline.token"), data: PipelineTokenEventDataSchema }),
  z.object({ event: z.literal("pipeline.done"), data: PipelineDoneEventDataSchema }),
  z.object({ event: z.literal("pipeline.error"), data: PipelineErrorEventDataSchema }),
]);
export type PipelineSSEEvent = z.infer<typeof PipelineSSEEventSchema>;
