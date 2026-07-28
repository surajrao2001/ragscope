import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PipelineSSEEvent } from "@ragscope/shared-types";
import { applyPipelineEvent, type PipelineStoreActions } from "@/lib/query/applyPipelineEvent";

function fakeStore() {
  return {
    setConnection: vi.fn<PipelineStoreActions["setConnection"]>(),
    setStage: vi.fn<PipelineStoreActions["setStage"]>(),
    setChunks: vi.fn<PipelineStoreActions["setChunks"]>(),
    setAssembled: vi.fn<PipelineStoreActions["setAssembled"]>(),
    setQueryMeta: vi.fn<PipelineStoreActions["setQueryMeta"]>(),
    appendToken: vi.fn<PipelineStoreActions["appendToken"]>(),
    setError: vi.fn<PipelineStoreActions["setError"]>(),
  };
}

describe("applyPipelineEvent", () => {
  let store: ReturnType<typeof fakeStore>;

  beforeEach(() => {
    store = fakeStore();
  });

  it("maps pipeline.stage to setStage", () => {
    const event: PipelineSSEEvent = {
      event: "pipeline.stage",
      data: { stage: "retrieve", status: "active" },
    };
    applyPipelineEvent(store, event);
    expect(store.setStage).toHaveBeenCalledWith("retrieve", "active", undefined);
    expect(store.setChunks).not.toHaveBeenCalled();
  });

  it("passes latency_ms and dispatches chunks when a retrieve stage succeeds", () => {
    const chunk = { chunk_id: "c1", document_id: "d1", chunk_index: 0, content: "hello", score: 0.9 };
    const event: PipelineSSEEvent = {
      event: "pipeline.stage",
      data: { stage: "retrieve", status: "success", latency_ms: 142, chunks: [chunk] },
    };
    applyPipelineEvent(store, event);
    expect(store.setStage).toHaveBeenCalledWith("retrieve", "success", 142);
    expect(store.setChunks).toHaveBeenCalledWith([chunk]);
  });

  it("stores assembled context payload from assemble_context success", () => {
    const event: PipelineSSEEvent = {
      event: "pipeline.stage",
      data: {
        stage: "assemble_context",
        status: "success",
        latency_ms: 10,
        low_confidence: false,
        context: "[chunk 0 | doc] hello",
        assembled_context_tokens: 12,
        system_prompt: "Answer only from context.",
        retrieval_min_score: 0.5,
        max_context_tokens: 3000,
        top_k: 5,
      },
    };
    applyPipelineEvent(store, event);
    expect(store.setAssembled).toHaveBeenCalledWith({
      context: "[chunk 0 | doc] hello",
      assembledContextTokens: 12,
      systemPrompt: "Answer only from context.",
      retrievalMinScore: 0.5,
      maxContextTokens: 3000,
      topK: 5,
    });
  });

  it("synthesizes a generate=success transition when assemble_context reports low confidence", () => {
    const event: PipelineSSEEvent = {
      event: "pipeline.stage",
      data: { stage: "assemble_context", status: "success", latency_ms: 10, low_confidence: true },
    };
    applyPipelineEvent(store, event);
    expect(store.setStage).toHaveBeenNthCalledWith(1, "assemble_context", "success", 10, true);
    expect(store.setStage).toHaveBeenNthCalledWith(2, "generate", "success", 0);
  });

  it("does not synthesize a generate transition when confidence is fine", () => {
    const event: PipelineSSEEvent = {
      event: "pipeline.stage",
      data: { stage: "assemble_context", status: "success", latency_ms: 10, low_confidence: false },
    };
    applyPipelineEvent(store, event);
    expect(store.setStage).toHaveBeenCalledTimes(1);
    expect(store.setStage).toHaveBeenCalledWith("assemble_context", "success", 10, false);
  });

  it("maps pipeline.token to appendToken", () => {
    const event: PipelineSSEEvent = { event: "pipeline.token", data: { token: "The" } };
    applyPipelineEvent(store, event);
    expect(store.appendToken).toHaveBeenCalledWith("The");
  });

  it("maps pipeline.done to setQueryMeta + setConnection('done')", () => {
    const event: PipelineSSEEvent = {
      event: "pipeline.done",
      data: { query_id: "11111111-1111-1111-1111-111111111111", total_latency_ms: 1830 },
    };
    applyPipelineEvent(store, event);
    expect(store.setQueryMeta).toHaveBeenCalledWith("11111111-1111-1111-1111-111111111111", 1830);
    expect(store.setConnection).toHaveBeenCalledWith("done");
  });

  it("maps pipeline.error to setError, keyed by the failing stage", () => {
    const event: PipelineSSEEvent = {
      event: "pipeline.error",
      data: { stage: "generate", message: "LLM provider unavailable" },
    };
    applyPipelineEvent(store, event);
    expect(store.setError).toHaveBeenCalledWith("generate", "LLM provider unavailable");
  });

  it("falls back pipeline.error stages outside the live canvas (done/error) to 'generate'", () => {
    const event: PipelineSSEEvent = {
      event: "pipeline.error",
      data: { stage: "error", message: "unexpected" },
    };
    applyPipelineEvent(store, event);
    expect(store.setError).toHaveBeenCalledWith("generate", "unexpected");
  });
});
