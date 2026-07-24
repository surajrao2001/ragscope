/**
 * Shared types between `apps/web` (Next.js BFF + UI) and `services/rag-engine`
 * (FastAPI). These mirror the SSE event contract and pipeline schema defined
 * in RAG_Workbench_Blueprint.md so both sides stay in sync as the pipeline
 * evolves. This package intentionally ships no runtime code — types only.
 */

export type PipelineStage = "embed" | "retrieve" | "assemble_context" | "generate";

export type PipelineStatus = "pending" | "active" | "success" | "error";

export interface RetrievedChunk {
  id: string;
  documentId: string;
  documentTitle: string;
  chunkIndex: number;
  content: string;
  score: number;
}

export interface PipelineStagePayload {
  stage: PipelineStage;
  status: PipelineStatus;
  latencyMs?: number;
  chunks?: RetrievedChunk[];
  message?: string;
}

export interface PipelineTokenPayload {
  token: string;
}

export interface PipelineDonePayload {
  queryId: string;
  totalLatencyMs: number;
}

export interface PipelineErrorPayload {
  stage: PipelineStage;
  message: string;
}

export type PipelineEvent =
  | { event: "pipeline.stage"; data: PipelineStagePayload }
  | { event: "pipeline.token"; data: PipelineTokenPayload }
  | { event: "pipeline.done"; data: PipelineDonePayload }
  | { event: "pipeline.error"; data: PipelineErrorPayload };

export type DocumentSourceType = "pdf" | "txt" | "md" | "url";

export type DocumentStatus = "processing" | "ready" | "failed";

export interface DocumentSummary {
  id: string;
  title: string;
  sourceType: DocumentSourceType;
  status: DocumentStatus;
  chunkCount: number;
  createdAt: string;
}

export interface QuerySummary {
  id: string;
  documentId: string | null;
  prompt: string;
  createdAt: string;
}

export interface ApiErrorShape {
  error: {
    code: string;
    message: string;
  };
}
