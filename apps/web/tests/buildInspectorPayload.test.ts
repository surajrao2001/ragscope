import { describe, expect, it } from "vitest";
import {
  buildAssembledPromptView,
  buildInspectorPayload,
} from "@/lib/inspector/buildInspectorPayload";
import type { StageState } from "@/lib/store/pipelineStore";
import type { WorkbenchStage } from "@ragscope/shared-types";

const pendingStages: Record<WorkbenchStage, StageState> = {
  embed: { status: "pending" },
  retrieve: { status: "pending" },
  assemble_context: { status: "pending" },
  generate: { status: "pending" },
};

describe("buildInspectorPayload", () => {
  it("projects live store fields without inventing mock chunks", () => {
    const payload = buildInspectorPayload({
      mode: "live",
      connection: "done",
      prompt: "What is pgvector?",
      queryId: "11111111-1111-1111-1111-111111111111",
      totalLatencyMs: 1200,
      chunks: [
        {
          chunk_id: "c1",
          document_id: "d1",
          document_title: "notes.md",
          chunk_index: 2,
          content: "pgvector lives in Postgres.",
          score: 0.88,
        },
      ],
      assembled: {
        context: "[chunk 2 | notes.md] pgvector lives in Postgres.",
        assembledContextTokens: 14,
        systemPrompt: "Cite chunks.",
        retrievalMinScore: 0.5,
        maxContextTokens: 3000,
        topK: 5,
      },
      stages: {
        ...pendingStages,
        assemble_context: { status: "success", latencyMs: 12, lowConfidence: false },
      },
      errorMessage: null,
    });

    expect(payload.mode).toBe("live");
    expect(payload.chunks).toHaveLength(1);
    expect(payload.chunks[0]?.score).toBe(0.88);
    expect(payload.assemble_context.context).toContain("pgvector");
    expect(payload.retrieval?.top_k).toBe(5);
    expect(payload.error).toBeNull();
  });

  it("keeps empty runs empty instead of falling back to fixtures", () => {
    const payload = buildInspectorPayload({
      mode: "idle",
      connection: "idle",
      prompt: null,
      queryId: null,
      totalLatencyMs: null,
      chunks: [],
      assembled: null,
      stages: pendingStages,
      errorMessage: null,
    });

    expect(payload.chunks).toEqual([]);
    expect(payload.assemble_context.context).toBeNull();
    expect(payload.retrieval).toBeNull();
  });
});

describe("buildAssembledPromptView", () => {
  it("renders system, context, and question sections", () => {
    const text = buildAssembledPromptView({
      prompt: "Why pgvector?",
      assembled: {
        context: "chunk text",
        assembledContextTokens: 3,
        systemPrompt: "Answer from context.",
      },
    });

    expect(text).toContain("## system");
    expect(text).toContain("Answer from context.");
    expect(text).toContain("## context");
    expect(text).toContain("chunk text");
    expect(text).toContain("## question");
    expect(text).toContain("Why pgvector?");
  });

  it("explains empty context when assembly ran but filtered everything", () => {
    const text = buildAssembledPromptView({
      prompt: "Anything?",
      assembled: {
        context: "",
        assembledContextTokens: 0,
        systemPrompt: "Answer from context.",
      },
    });

    expect(text).toContain("low confidence");
  });
});
