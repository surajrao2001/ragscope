import type { ApiError } from "@ragscope/shared-types";
import { usePipelineStore } from "@/lib/store/pipelineStore";
import { applyPipelineEvent } from "./applyPipelineEvent";
import { parseSseEvent, splitSseFrames } from "./sseParser";

export interface RunPipelineStreamParams {
  prompt: string;
  documentId?: string | null;
  signal?: AbortSignal;
}

/**
 * Drives the pipeline store through a *real* query lifecycle by POSTing to
 * the Next.js BFF relay (`/api/query`) and reading its `text/event-stream`
 * body with `fetch` + `ReadableStream`.
 *
 * A plain `EventSource` can't be used here (blueprint §8/§21 constraint):
 * it only supports GET with no request body and no way to attach cookies
 * to a cross-origin-style POST the way this app needs, so the SSE frames
 * are parsed by hand from the streamed bytes instead (`sseParser.ts`).
 *
 * Mirrors `runDemoPipeline`'s call-site shape (reset -> connecting -> ...
 * -> done/error) so swapping between "Run demo" and "Run query" in the
 * workbench UI doesn't require the store or components to change.
 */
export async function runPipelineStream({
  prompt,
  documentId = null,
  signal,
}: RunPipelineStreamParams): Promise<void> {
  const store = usePipelineStore.getState();
  store.reset();
  store.setConnection("connecting");

  let response: Response;
  try {
    response = await fetch("/api/query", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, document_id: documentId }),
      signal,
    });
  } catch (error) {
    if (isAbortError(error)) return;
    store.setError("embed", error instanceof Error ? error.message : "Failed to reach the query API.");
    return;
  }

  if (!response.ok || !response.body) {
    store.setError("embed", await describeErrorResponse(response));
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let sawEvent = false;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const { frames, rest } = splitSseFrames(buffer);
      buffer = rest;

      for (const frame of frames) {
        const event = parseSseEvent(frame);
        if (!event) continue;

        if (!sawEvent) {
          // Flips from "connecting" to "streaming" on the first real
          // pipeline event rather than on HTTP headers, since the
          // upstream connection can open well before the orchestrator
          // (FastAPI) actually starts emitting stage events.
          sawEvent = true;
          store.setConnection("streaming");
        }
        applyPipelineEvent(store, event);
      }
    }
  } catch (error) {
    if (isAbortError(error) || signal?.aborted) return;
    store.setError("generate", error instanceof Error ? error.message : "Stream interrupted unexpectedly.");
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

async function describeErrorResponse(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as ApiError;
    return body.error?.message ?? `Request failed with status ${response.status}`;
  } catch {
    return `Request failed with status ${response.status}`;
  }
}
