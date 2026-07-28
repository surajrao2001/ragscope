import { afterEach, describe, expect, it, vi } from "vitest";
import { runPipelineStream } from "@/lib/query/runPipelineStream";
import { usePipelineStore } from "@/lib/store/pipelineStore";

function sseResponse(body: string, init?: ResponseInit): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(body));
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
    ...init,
  });
}

afterEach(() => {
  usePipelineStore.getState().reset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("runPipelineStream", () => {
  it("streams SSE events into the pipeline store", async () => {
    const frames =
      'event: pipeline.stage\ndata: {"stage":"retrieve","status":"active"}\n\n' +
      'event: pipeline.token\ndata: {"token":"Hi"}\n\n' +
      'event: pipeline.done\ndata: {"query_id":"11111111-1111-1111-1111-111111111111","total_latency_ms":42}\n\n';

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(sseResponse(frames)));

    await runPipelineStream({ prompt: "hello", documentId: "doc-1" });

    const state = usePipelineStore.getState();
    expect(fetch).toHaveBeenCalledWith("/api/query", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "hello", document_id: "doc-1" }),
      signal: undefined,
    });
    expect(state.connection).toBe("done");
    expect(state.mode).toBe("live");
    expect(state.prompt).toBe("hello");
    expect(state.tokens.join("")).toBe("Hi");
    expect(state.stages.retrieve.status).toBe("active");
  });

  it("sets an embed-stage error when the HTTP response is not ok", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { code: "unauthorized", message: "Sign in required." } }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        })
      )
    );

    await runPipelineStream({ prompt: "hello" });

    const state = usePipelineStore.getState();
    expect(state.connection).toBe("error");
    expect(state.stages.embed.status).toBe("error");
    expect(state.errorMessage).toBe("Sign in required.");
  });

  it("falls back to a status message when the error body is not JSON", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("nope", { status: 503 })));

    await runPipelineStream({ prompt: "hello" });

    expect(usePipelineStore.getState().errorMessage).toBe("Request failed with status 503");
  });

  it("sets an embed-stage error on network failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));

    await runPipelineStream({ prompt: "hello" });

    expect(usePipelineStore.getState().errorMessage).toBe("offline");
    expect(usePipelineStore.getState().stages.embed.status).toBe("error");
  });

  it("returns quietly when fetch is aborted", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new DOMException("The operation was aborted.", "AbortError"))
    );

    await runPipelineStream({ prompt: "hello", signal: AbortSignal.abort() });

    const state = usePipelineStore.getState();
    expect(state.connection).toBe("connecting");
    expect(state.errorMessage).toBeNull();
    expect(state.stages.embed.status).toBe("pending");
  });
});
