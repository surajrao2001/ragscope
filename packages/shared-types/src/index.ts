export * from "./document";
export * from "./query";
export * from "./retrieval";
export * from "./sse-events";
export * from "./errors";

/** Convenience aliases matching names used across apps/web. */
export type { PipelineSSEEvent as PipelineEvent } from "./sse-events";
export type { ApiError as ApiErrorShape } from "./errors";
