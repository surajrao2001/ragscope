import type {
  PipelineSSEEvent,
  PipelineStage,
  RetrievedChunk,
  WorkbenchStage,
} from "@ragscope/shared-types";
import type { AssembledContextState, ConnectionState } from "@/lib/store/pipelineStore";

/**
 * The slice of `usePipelineStore`'s actions this dispatcher needs. Typed
 * as a plain interface (rather than importing the Zustand hook directly)
 * so the mapping logic is a pure function of `(store, event) -> void` and
 * can be unit-tested against a fake store with no Zustand/React runtime.
 */
export interface PipelineStoreActions {
  setConnection: (state: ConnectionState) => void;
  setStage: (
    stage: WorkbenchStage,
    status: "pending" | "active" | "success" | "error",
    latencyMs?: number,
    lowConfidence?: boolean
  ) => void;
  setChunks: (chunks: RetrievedChunk[]) => void;
  setAssembled: (assembled: AssembledContextState) => void;
  setQueryMeta: (queryId: string, totalLatencyMs: number) => void;
  appendToken: (token: string) => void;
  setError: (stage: WorkbenchStage, message: string) => void;
}

/** `query_pipeline_events`/SSE stages that aren't drawn on the live canvas (blueprint §6 vs §8). */
function toWorkbenchStage(stage: PipelineStage): WorkbenchStage {
  return stage === "done" || stage === "error" ? "generate" : stage;
}

/**
 * Applies one parsed `pipeline.*` SSE event to the pipeline store — the
 * single mapping referenced by the blueprint's data flow diagram (§5):
 * `pipeline.stage` -> stage transition (+ chunks / assembled context),
 * `pipeline.token` -> append, `pipeline.done`/`pipeline.error` -> terminal
 * connection state.
 */
export function applyPipelineEvent(store: PipelineStoreActions, event: PipelineSSEEvent): void {
  switch (event.event) {
    case "pipeline.stage": {
      const {
        status,
        latency_ms,
        chunks,
        low_confidence,
        context,
        assembled_context_tokens,
        system_prompt,
        retrieval_min_score,
        max_context_tokens,
        top_k,
      } = event.data;
      const stage = toWorkbenchStage(event.data.stage);
      const latency = latency_ms ?? undefined;
      if (low_confidence == null) {
        store.setStage(stage, status, latency);
      } else {
        store.setStage(stage, status, latency, low_confidence);
      }
      if (chunks) {
        store.setChunks(chunks);
      }
      if (
        stage === "assemble_context" &&
        status === "success" &&
        (context != null ||
          assembled_context_tokens != null ||
          system_prompt != null)
      ) {
        store.setAssembled({
          context: context ?? "",
          assembledContextTokens: assembled_context_tokens ?? 0,
          systemPrompt: system_prompt ?? "",
          retrievalMinScore: retrieval_min_score ?? undefined,
          maxContextTokens: max_context_tokens ?? undefined,
          topK: top_k ?? undefined,
        });
      }
      // Orchestrator skips `generate` when confidence is too low (blueprint §21).
      if (stage === "assemble_context" && status === "success" && low_confidence) {
        store.setStage("generate", "success", 0);
      }
      return;
    }
    case "pipeline.token":
      store.appendToken(event.data.token);
      return;
    case "pipeline.done":
      store.setQueryMeta(event.data.query_id, event.data.total_latency_ms);
      store.setConnection("done");
      return;
    case "pipeline.error":
      store.setError(toWorkbenchStage(event.data.stage), event.data.message);
      return;
  }
}
