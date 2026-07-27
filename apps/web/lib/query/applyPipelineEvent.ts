import type {
  PipelineSSEEvent,
  PipelineStage,
  RetrievedChunk,
  WorkbenchStage,
} from "@ragscope/shared-types";
import type { ConnectionState } from "@/lib/store/pipelineStore";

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
 * `pipeline.stage` -> stage transition (+ chunks on retrieval), `pipeline.
 * token` -> append, `pipeline.done`/`pipeline.error` -> terminal connection
 * state. Extracted from `runPipelineStream` so the dispatch mapping itself
 * is unit-testable without mocking `fetch`/`ReadableStream`.
 */
export function applyPipelineEvent(store: PipelineStoreActions, event: PipelineSSEEvent): void {
  switch (event.event) {
    case "pipeline.stage": {
      const { status, latency_ms, chunks, low_confidence } = event.data;
      const stage = toWorkbenchStage(event.data.stage);
      // `low_confidence` is only ever present on the `assemble_context`
      // success event; omit the 4th arg otherwise so callers that only
      // asserted on `(stage, status, latencyMs)` aren't affected.
      if (low_confidence === undefined) {
        store.setStage(stage, status, latency_ms);
      } else {
        store.setStage(stage, status, latency_ms, low_confidence);
      }
      if (chunks) {
        store.setChunks(chunks);
      }
      // The orchestrator skips the `generate` stage entirely when
      // retrieval confidence is too low (blueprint §21) — no separate
      // `generate` stage event is ever emitted for that run. Without this,
      // the canvas's `generate`/`end` nodes would sit at "pending" forever
      // even though the query legitimately finished (with the low-
      // confidence message delivered as a normal `pipeline.token`).
      if (stage === "assemble_context" && status === "success" && low_confidence) {
        store.setStage("generate", "success", 0);
      }
      return;
    }
    case "pipeline.token":
      store.appendToken(event.data.token);
      return;
    case "pipeline.done":
      store.setConnection("done");
      return;
    case "pipeline.error":
      store.setError(toWorkbenchStage(event.data.stage), event.data.message);
      return;
  }
}
