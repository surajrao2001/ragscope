import { z } from "zod";

/** Mirrors `documents.id` for the FK on `queries.document_id`. */
export const QuerySchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  document_id: z.string().uuid().nullable(),
  prompt: z.string().min(1),
  created_at: z.string().datetime({ offset: true }),
});
export type Query = z.infer<typeof QuerySchema>;

/** Mirrors the `stage` check constraint on `query_pipeline_events`. */
export const PipelineStageSchema = z.enum([
  "embed",
  "retrieve",
  "assemble_context",
  "generate",
  "done",
  "error",
]);
export type PipelineStage = z.infer<typeof PipelineStageSchema>;

/**
 * Live canvas / workbench stages only (excludes persisted `done` / `error`
 * markers used on `query_pipeline_events` rows).
 */
export const WorkbenchStageSchema = z.enum([
  "embed",
  "retrieve",
  "assemble_context",
  "generate",
]);
export type WorkbenchStage = z.infer<typeof WorkbenchStageSchema>;

/** Mirrors the `status` check constraint on `query_pipeline_events`. */
export const PipelineEventStatusSchema = z.enum([
  "pending",
  "active",
  "success",
  "error",
]);
export type PipelineEventStatus = z.infer<typeof PipelineEventStatusSchema>;

/** Alias used by the workbench UI. */
export type PipelineStatus = PipelineEventStatus;

/**
 * Mirrors `query_pipeline_events` — the persisted row backing pipeline
 * replay and the observability/debug view. Distinct from the live SSE
 * events in `sse-events.ts`, which are the wire format for the same data.
 */
export const QueryPipelineEventSchema = z.object({
  id: z.string().uuid(),
  query_id: z.string().uuid(),
  stage: PipelineStageSchema,
  status: PipelineEventStatusSchema,
  payload: z.record(z.string(), z.unknown()).nullable(),
  latency_ms: z.number().int().nonnegative().nullable(),
  created_at: z.string().datetime({ offset: true }),
});
export type QueryPipelineEvent = z.infer<typeof QueryPipelineEventSchema>;
