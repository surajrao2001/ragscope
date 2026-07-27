import type { PipelineSSEEvent } from "@ragscope/shared-types";
import { PipelineSSEEventSchema } from "@ragscope/shared-types";

/**
 * A single decoded SSE frame, before its `data:` payload is parsed as JSON
 * and validated against the pipeline event contract. Kept as its own type
 * so the byte-level framing logic (`splitSseFrames`) stays independent of
 * the pipeline-specific schema (`parseSseEvent`).
 */
export interface RawSseFrame {
  event: string;
  data: string;
}

/**
 * Splits a raw SSE text buffer into complete frames plus any trailing
 * partial frame. Frames are separated by a blank line per the SSE spec;
 * `services/rag-engine/app/events.py::to_sse` always emits exactly one
 * `event:` line and one `data:` line per frame (blueprint §8), but this
 * also tolerates multiple `data:` lines (joined with `\n`, per spec) in
 * case that ever changes.
 *
 * The caller is expected to accumulate `rest` and prepend it to the next
 * chunk of bytes read off the stream — chunk boundaries from `fetch`'s
 * `ReadableStream` don't line up with SSE frame boundaries.
 */
export function splitSseFrames(buffer: string): { frames: RawSseFrame[]; rest: string } {
  const segments = buffer.split("\n\n");
  const rest = segments.pop() ?? "";
  const frames = segments
    .map(parseRawFrame)
    .filter((frame): frame is RawSseFrame => frame !== null);

  return { frames, rest };
}

function parseRawFrame(segment: string): RawSseFrame | null {
  let event: string | null = null;
  const dataLines: string[] = [];

  for (const rawLine of segment.split("\n")) {
    const line = rawLine.trimEnd();
    if (line.startsWith("event:")) {
      event = line.slice("event:".length).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice("data:".length).trim());
    }
    // Other SSE fields (`id:`, `retry:`, comments starting with `:`) aren't
    // part of the pipeline event contract and are intentionally ignored.
  }

  if (!event || dataLines.length === 0) {
    return null;
  }
  return { event, data: dataLines.join("\n") };
}

/**
 * Parses + validates a raw frame's `data:` JSON against the discriminated
 * `PipelineSSEEvent` union. Returns `null` (rather than throwing) for
 * malformed JSON or a shape that doesn't match any known event — the
 * stream reader logs and skips these instead of tearing down the whole
 * connection over one bad frame.
 */
export function parseSseEvent(frame: RawSseFrame): PipelineSSEEvent | null {
  let data: unknown;
  try {
    data = JSON.parse(frame.data);
  } catch {
    return null;
  }

  const parsed = PipelineSSEEventSchema.safeParse({ event: frame.event, data });
  return parsed.success ? parsed.data : null;
}
