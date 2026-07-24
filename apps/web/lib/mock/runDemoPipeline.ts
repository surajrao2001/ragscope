import { usePipelineStore } from "@/lib/store/pipelineStore";
import { mockAnswerTokens, mockRetrievedChunks, mockStageLatencies } from "@/lib/mock/pipeline";

const latencyFor = (stage: string) =>
  mockStageLatencies.find((entry) => entry.stage === stage)?.latencyMs ?? 100;

/**
 * Drives the pipeline store through a scripted replay of a real query
 * lifecycle (see RAG_Workbench_Blueprint.md §5) using local timers instead
 * of a real SSE connection. `feature/sse-streaming` swaps this call site
 * for a real EventSource without the UI needing to change — the store's
 * shape already matches the SSE event contract.
 *
 * Returns a cancel function that clears all pending timers.
 */
export function runDemoPipeline(): () => void {
  const store = usePipelineStore.getState();
  const timers: ReturnType<typeof setTimeout>[] = [];
  const after = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));

  store.reset();
  store.setConnection("connecting");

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
    store.setConnection("done");
  });

  return () => timers.forEach(clearTimeout);
}
