import { usePipelineStore } from "@/lib/store/pipelineStore";
import { mockAnswerTokens, mockContextPayload, mockRetrievedChunks, mockStageLatencies } from "@/lib/mock/pipeline";

const latencyFor = (stage: string) =>
  mockStageLatencies.find((entry) => entry.stage === stage)?.latencyMs ?? 100;

const DEMO_PROMPT = mockContextPayload.prompt;

/**
 * Drives the pipeline store through a scripted replay of a real query
 * lifecycle using local timers instead of a real SSE connection.
 * Returns a cancel function that clears all pending timers.
 */
export function runDemoPipeline(): () => void {
  const store = usePipelineStore.getState();
  const timers: ReturnType<typeof setTimeout>[] = [];
  const after = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));

  store.beginRun("demo", DEMO_PROMPT);

  after(250, () => {
    store.setStage("embed", "active");
  });

  after(650, () => {
    store.setStage("embed", "success", latencyFor("embed"));
    store.setStage("retrieve", "active");
  });

  after(1250, () => {
    store.setStage("retrieve", "success", latencyFor("retrieve"));
    store.setChunks(mockRetrievedChunks);
    store.setStage("assemble_context", "active");
  });

  after(1650, () => {
    store.setStage("assemble_context", "success", latencyFor("assemble_context"));
    store.setAssembled({
      context: mockRetrievedChunks
        .map(
          (chunk) =>
            `[chunk ${chunk.chunk_index} | ${chunk.document_title ?? chunk.document_id}] ${chunk.content}`
        )
        .join("\n\n"),
      assembledContextTokens: mockContextPayload.assembled_context_tokens,
      systemPrompt: mockContextPayload.system_prompt,
      retrievalMinScore: mockContextPayload.retrieval.threshold,
      maxContextTokens: 3000,
      topK: mockContextPayload.retrieval.top_k,
    });
    store.setStage("generate", "active");
    store.setConnection("streaming");
  });

  const tokenStartDelay = 1750;
  mockAnswerTokens.forEach((token, index) => {
    after(tokenStartDelay + index * 34, () => {
      usePipelineStore.getState().appendToken(token);
    });
  });

  after(tokenStartDelay + mockAnswerTokens.length * 34 + 200, () => {
    store.setStage("generate", "success", latencyFor("generate"));
    store.setQueryMeta("00000000-0000-4000-8000-00000000demo", 1830);
    store.setConnection("done");
  });

  return () => timers.forEach(clearTimeout);
}
