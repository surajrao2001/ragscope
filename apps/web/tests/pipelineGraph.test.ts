import { describe, expect, it } from "vitest";
import type { WorkbenchStage } from "@ragscope/shared-types";
import type { StageState } from "@/lib/store/pipelineStore";
import { buildEdges, buildNodes, statusOf, terminalStatus } from "@/components/canvas/pipelineGraph";

const pending: Record<WorkbenchStage, StageState> = {
  embed: { status: "pending" },
  retrieve: { status: "pending" },
  assemble_context: { status: "pending" },
  generate: { status: "pending" },
};

function stagesWith(overrides: Partial<Record<WorkbenchStage, StageState>>): Record<WorkbenchStage, StageState> {
  return { ...pending, ...overrides };
}

describe("terminalStatus / statusOf", () => {
  it("keeps the end terminal pending mid-run", () => {
    const stages = stagesWith({ embed: { status: "success" }, retrieve: { status: "active" } });
    expect(terminalStatus(stages, "streaming")).toBe("pending");
    expect(statusOf("start", stages, "streaming")).toBe("success");
  });

  it("marks the end terminal success once generate succeeds", () => {
    const stages = stagesWith({ generate: { status: "success", latencyMs: 900 } });
    expect(terminalStatus(stages, "done")).toBe("success");
  });

  it("marks the end terminal error when generate itself fails", () => {
    const stages = stagesWith({ generate: { status: "error" } });
    expect(terminalStatus(stages, "error")).toBe("error");
  });

  it("falls back to the connection's error state when an earlier stage fails and generate never runs", () => {
    const stages = stagesWith({ embed: { status: "error" } });
    expect(terminalStatus(stages, "error")).toBe("error");
  });
});

describe("buildEdges", () => {
  it("marks the active edge into the currently-active stage", () => {
    const stages = stagesWith({ embed: { status: "success" }, retrieve: { status: "active" } });
    const edges = buildEdges(stages, "streaming");
    const embedToRetrieve = edges.find((edge) => edge.id === "e-embed-retrieve")!;
    expect(embedToRetrieve.data).toEqual({ active: true, complete: false, error: false });
  });

  it("marks an edge complete once its target succeeded", () => {
    const stages = stagesWith({ embed: { status: "success" } });
    const edges = buildEdges(stages, "streaming");
    const startToEmbed = edges.find((edge) => edge.id === "e-start-embed")!;
    expect(startToEmbed.data).toEqual({ active: false, complete: true, error: false });
  });

  it("brackets a failed stage with error edges on both sides, leaving downstream edges idle", () => {
    const stages = stagesWith({ embed: { status: "success" }, retrieve: { status: "error" } });
    const edges = buildEdges(stages, "error");

    expect(edges.find((edge) => edge.id === "e-embed-retrieve")!.data).toEqual({
      active: false,
      complete: false,
      error: true,
    });
    expect(edges.find((edge) => edge.id === "e-retrieve-assemble_context")!.data).toEqual({
      active: false,
      complete: false,
      error: true,
    });
    expect(edges.find((edge) => edge.id === "e-assemble_context-generate")!.data).toEqual({
      active: false,
      complete: false,
      error: false,
    });
  });
});

describe("buildNodes", () => {
  it("surfaces the retrieved chunk count only once retrieve succeeds", () => {
    const stages = stagesWith({ retrieve: { status: "active" } });
    const activeNodes = buildNodes(stages, "streaming", 5, null);
    expect(activeNodes.find((node) => node.id === "retrieve")!.data.chunkCount).toBeUndefined();

    const successStages = stagesWith({ retrieve: { status: "success", latencyMs: 120 } });
    const successNodes = buildNodes(successStages, "streaming", 5, null);
    expect(successNodes.find((node) => node.id === "retrieve")!.data.chunkCount).toBe(5);
  });

  it("carries the low-confidence flag onto the assemble_context node only", () => {
    const stages = stagesWith({ assemble_context: { status: "success", lowConfidence: true } });
    const nodes = buildNodes(stages, "streaming", 0, null);
    expect(nodes.find((node) => node.id === "assemble_context")!.data.lowConfidence).toBe(true);
    expect(nodes.find((node) => node.id === "retrieve")!.data.lowConfidence).toBeUndefined();
  });

  it("swaps the errored stage's description for the store's error message", () => {
    const stages = stagesWith({ generate: { status: "error" } });
    const nodes = buildNodes(stages, "error", 0, "LLM provider unavailable");
    expect(nodes.find((node) => node.id === "generate")!.data.description).toBe("LLM provider unavailable");
  });

  it("reflects generate's success on the end terminal node", () => {
    const stages = stagesWith({ generate: { status: "success" } });
    const nodes = buildNodes(stages, "done", 0, null);
    expect(nodes.find((node) => node.id === "end")!.data.status).toBe("success");
  });
});
