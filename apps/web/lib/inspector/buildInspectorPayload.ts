import type { RetrievedChunk } from "@ragscope/shared-types";
import type {
  AssembledContextState,
  ConnectionState,
  PipelineRunMode,
  StageState,
} from "@/lib/store/pipelineStore";
import type { WorkbenchStage } from "@ragscope/shared-types";

export interface InspectorPayloadInput {
  mode: PipelineRunMode;
  connection: ConnectionState;
  prompt: string | null;
  queryId: string | null;
  totalLatencyMs: number | null;
  chunks: RetrievedChunk[];
  assembled: AssembledContextState | null;
  stages: Record<WorkbenchStage, StageState>;
  errorMessage: string | null;
}

/**
 * Pure projection of the pipeline store into the Monaco JSON tab. Keeps
 * mock/demo fixtures out of the live inspector — empty runs stay empty.
 */
export function buildInspectorPayload(input: InspectorPayloadInput) {
  const {
    mode,
    connection,
    prompt,
    queryId,
    totalLatencyMs,
    chunks,
    assembled,
    stages,
    errorMessage,
  } = input;

  return {
    mode,
    connection,
    query_id: queryId,
    prompt,
    total_latency_ms: totalLatencyMs,
    retrieval: assembled
      ? {
          top_k: assembled.topK ?? null,
          similarity_metric: "cosine",
          min_score: assembled.retrievalMinScore ?? null,
          max_context_tokens: assembled.maxContextTokens ?? null,
        }
      : null,
    chunks: chunks.map((chunk) => ({
      chunk_id: chunk.chunk_id,
      document_id: chunk.document_id,
      document_title: chunk.document_title ?? null,
      chunk_index: chunk.chunk_index,
      score: chunk.score,
      content: chunk.content,
    })),
    assemble_context: {
      low_confidence: stages.assemble_context.lowConfidence ?? false,
      assembled_context_tokens: assembled?.assembledContextTokens ?? null,
      system_prompt: assembled?.systemPrompt ?? null,
      context: assembled?.context ?? null,
    },
    stage_latencies_ms: {
      embed: stages.embed.latencyMs ?? null,
      retrieve: stages.retrieve.latencyMs ?? null,
      assemble_context: stages.assemble_context.latencyMs ?? null,
      generate: stages.generate.latencyMs ?? null,
    },
    error: errorMessage,
  };
}

export function buildAssembledPromptView(input: {
  prompt: string | null;
  assembled: AssembledContextState | null;
}): string {
  const system = input.assembled?.systemPrompt?.trim();
  const context = input.assembled?.context?.trim();
  const question = input.prompt?.trim();

  const sections: string[] = [];
  if (system) {
    sections.push(`## system\n${system}`);
  }
  if (context) {
    sections.push(`## context\n${context}`);
  } else if (input.assembled) {
    sections.push("## context\n(empty — low confidence or no chunks cleared the score threshold)");
  }
  if (question) {
    sections.push(`## question\n${question}`);
  }
  return sections.join("\n\n");
}
