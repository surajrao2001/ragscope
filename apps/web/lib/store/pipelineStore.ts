import { create } from "zustand";
import type { PipelineStage, PipelineStatus, RetrievedChunk } from "@ragscope/shared-types";

export const PIPELINE_STAGES: PipelineStage[] = [
  "embed",
  "retrieve",
  "assemble_context",
  "generate",
];

export interface StageState {
  status: PipelineStatus;
  latencyMs?: number;
}

export type ConnectionState = "idle" | "connecting" | "streaming" | "done" | "error";

interface PipelineStoreState {
  connection: ConnectionState;
  stages: Record<PipelineStage, StageState>;
  chunks: RetrievedChunk[];
  tokens: string[];
  errorMessage: string | null;

  setConnection: (state: ConnectionState) => void;
  setStage: (stage: PipelineStage, status: PipelineStatus, latencyMs?: number) => void;
  setChunks: (chunks: RetrievedChunk[]) => void;
  appendToken: (token: string) => void;
  setError: (stage: PipelineStage, message: string) => void;
  reset: () => void;
}

const initialStages: Record<PipelineStage, StageState> = {
  embed: { status: "pending" },
  retrieve: { status: "pending" },
  assemble_context: { status: "pending" },
  generate: { status: "pending" },
};

/**
 * Client-side streaming buffer for one in-flight (or replayed) query.
 * This is the skeleton the SSE relay (feature/sse-streaming) will dispatch
 * into: `pipeline.stage` -> setStage, `pipeline.token` -> appendToken,
 * `pipeline.done`/`pipeline.error` -> setConnection/setError. Kept as a
 * plain Zustand store (not React Query) because it's high-frequency,
 * client-only, transient state — not server cache.
 */
export const usePipelineStore = create<PipelineStoreState>((set) => ({
  connection: "idle",
  stages: initialStages,
  chunks: [],
  tokens: [],
  errorMessage: null,

  setConnection: (connection) => set({ connection }),

  setStage: (stage, status, latencyMs) =>
    set((state) => ({
      stages: {
        ...state.stages,
        [stage]: { status, latencyMs: latencyMs ?? state.stages[stage].latencyMs },
      },
    })),

  setChunks: (chunks) => set({ chunks }),

  appendToken: (token) => set((state) => ({ tokens: [...state.tokens, token] })),

  setError: (stage, message) =>
    set((state) => ({
      connection: "error",
      errorMessage: message,
      stages: { ...state.stages, [stage]: { status: "error" } },
    })),

  reset: () =>
    set({
      connection: "idle",
      stages: initialStages,
      chunks: [],
      tokens: [],
      errorMessage: null,
    }),
}));
