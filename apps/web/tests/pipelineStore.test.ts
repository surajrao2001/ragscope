import { beforeEach, describe, expect, it } from "vitest";
import { usePipelineStore } from "@/lib/store/pipelineStore";

describe("usePipelineStore", () => {
  beforeEach(() => {
    usePipelineStore.getState().reset();
  });

  it("starts idle with every stage pending", () => {
    const state = usePipelineStore.getState();
    expect(state.connection).toBe("idle");
    expect(state.stages.embed.status).toBe("pending");
    expect(state.stages.generate.status).toBe("pending");
    expect(state.tokens).toHaveLength(0);
  });

  it("transitions a stage's status and records latency", () => {
    usePipelineStore.getState().setStage("retrieve", "active");
    expect(usePipelineStore.getState().stages.retrieve.status).toBe("active");

    usePipelineStore.getState().setStage("retrieve", "success", 142);
    const retrieve = usePipelineStore.getState().stages.retrieve;
    expect(retrieve.status).toBe("success");
    expect(retrieve.latencyMs).toBe(142);
  });

  it("records a stage's low-confidence flag and preserves it across latency-only updates", () => {
    usePipelineStore.getState().setStage("assemble_context", "success", 10, true);
    expect(usePipelineStore.getState().stages.assemble_context.lowConfidence).toBe(true);

    usePipelineStore.getState().setStage("assemble_context", "success", 12);
    expect(usePipelineStore.getState().stages.assemble_context.lowConfidence).toBe(true);
  });

  it("appends streamed tokens in order", () => {
    const { appendToken } = usePipelineStore.getState();
    appendToken("The ");
    appendToken("workbench ");
    appendToken("streams.");

    expect(usePipelineStore.getState().tokens.join("")).toBe("The workbench streams.");
  });

  it("marks the failing stage and connection state on error", () => {
    usePipelineStore.getState().setError("generate", "LLM provider unavailable");
    const state = usePipelineStore.getState();
    expect(state.connection).toBe("error");
    expect(state.stages.generate.status).toBe("error");
    expect(state.errorMessage).toBe("LLM provider unavailable");
  });

  it("reset restores initial state", () => {
    const store = usePipelineStore.getState();
    store.beginRun("live", "hello?");
    store.setStage("embed", "success", 84);
    store.appendToken("hi");
    store.reset();

    const state = usePipelineStore.getState();
    expect(state.mode).toBe("idle");
    expect(state.prompt).toBeNull();
    expect(state.assembled).toBeNull();
    expect(state.stages.embed.status).toBe("pending");
    expect(state.tokens).toHaveLength(0);
  });

  it("beginRun seeds mode and prompt while clearing prior run buffers", () => {
    const store = usePipelineStore.getState();
    store.setChunks([{ chunk_id: "c1", document_id: "d1", chunk_index: 0, content: "x", score: 0.9 }]);
    store.beginRun("demo", "How are embeddings stored?");

    const state = usePipelineStore.getState();
    expect(state.mode).toBe("demo");
    expect(state.prompt).toBe("How are embeddings stored?");
    expect(state.connection).toBe("connecting");
    expect(state.chunks).toHaveLength(0);
  });
});
