import { create } from "zustand";
import type {
  PipelineStatus,
  RetrievedChunk,
  WorkbenchStage,
} from "@ragscope/shared-types";

export const PIPELINE_STAGES: WorkbenchStage[] = [
  "embed",
  "retrieve",
  "assemble_context",
  "generate",
];

export interface StageState {
  status: PipelineStatus;
  latencyMs?: number;
  /** Set on `assemble_context` when retrieval confidence is below threshold (blueprint §21). */
  lowConfidence?: boolean;
}

export type ConnectionState = "idle" | "connecting" | "streaming" | "done" | "error";

export type PipelineRunMode = "idle" | "demo" | "live";

export interface AssembledContextState {
  context: string;
  assembledContextTokens: number;
  systemPrompt: string;
  retrievalMinScore?: number;
  maxContextTokens?: number;
  topK?: number;
}

interface PipelineStoreState {
  connection: ConnectionState;
  mode: PipelineRunMode;
  prompt: string | null;
  queryId: string | null;
  totalLatencyMs: number | null;
  stages: Record<WorkbenchStage, StageState>;
  chunks: RetrievedChunk[];
  assembled: AssembledContextState | null;
  tokens: string[];
  errorMessage: string | null;

  setConnection: (state: ConnectionState) => void;
  beginRun: (mode: Exclude<PipelineRunMode, "idle">, prompt: string) => void;
  setStage: (
    stage: WorkbenchStage,
    status: PipelineStatus,
    latencyMs?: number,
    lowConfidence?: boolean
  ) => void;
  setChunks: (chunks: RetrievedChunk[]) => void;
  setAssembled: (assembled: AssembledContextState) => void;
  setQueryMeta: (queryId: string, totalLatencyMs: number) => void;
  appendToken: (token: string) => void;
  setError: (stage: WorkbenchStage, message: string) => void;
  reset: () => void;
}

const initialStages: Record<WorkbenchStage, StageState> = {
  embed: { status: "pending" },
  retrieve: { status: "pending" },
  assemble_context: { status: "pending" },
  generate: { status: "pending" },
};

/**
 * Client-side streaming buffer for one in-flight (or replayed) query.
 * SSE relay dispatches into: `pipeline.stage` -> setStage (+ chunks /
 * assembled context), `pipeline.token` -> appendToken, `pipeline.done` /
 * `pipeline.error` -> setConnection / setError. Plain Zustand (not React
 * Query) because it's high-frequency, client-only, transient state.
 */
export const usePipelineStore = create<PipelineStoreState>((set) => ({
  connection: "idle",
  mode: "idle",
  prompt: null,
  queryId: null,
  totalLatencyMs: null,
  stages: initialStages,
  chunks: [],
  assembled: null,
  tokens: [],
  errorMessage: null,

  setConnection: (connection) => set({ connection }),

  beginRun: (mode, prompt) =>
    set({
      connection: "connecting",
      mode,
      prompt,
      queryId: null,
      totalLatencyMs: null,
      stages: initialStages,
      chunks: [],
      assembled: null,
      tokens: [],
      errorMessage: null,
    }),

  setStage: (stage, status, latencyMs, lowConfidence) =>
    set((state) => ({
      stages: {
        ...state.stages,
        [stage]: {
          status,
          latencyMs: latencyMs ?? state.stages[stage].latencyMs,
          lowConfidence: lowConfidence ?? state.stages[stage].lowConfidence,
        },
      },
    })),

  setChunks: (chunks) => set({ chunks }),

  setAssembled: (assembled) => set({ assembled }),

  setQueryMeta: (queryId, totalLatencyMs) => set({ queryId, totalLatencyMs }),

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
      mode: "idle",
      prompt: null,
      queryId: null,
      totalLatencyMs: null,
      stages: initialStages,
      chunks: [],
      assembled: null,
      tokens: [],
      errorMessage: null,
    }),
}));
