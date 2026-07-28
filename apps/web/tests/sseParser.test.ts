import { describe, expect, it } from "vitest";
import { parseSseEvent, splitSseFrames } from "@/lib/query/sseParser";

/**
 * Sample frames mirror the exact wire contract emitted by
 * `services/rag-engine/app/events.py::to_sse` (blueprint §8):
 *
 *   event: pipeline.stage   data: {"stage":"retrieve","status":"active"}
 *   event: pipeline.stage   data: {"stage":"retrieve","status":"success","latency_ms":142,"chunks":[...]}
 *   event: pipeline.token   data: {"token":"The"}
 *   event: pipeline.done    data: {"query_id":"...","total_latency_ms":1830}
 *   event: pipeline.error   data: {"stage":"generate","message":"..."}
 */
const STAGE_ACTIVE_FRAME = 'event: pipeline.stage\ndata: {"stage":"retrieve","status":"active"}\n\n';
const STAGE_SUCCESS_FRAME =
  'event: pipeline.stage\ndata: {"stage":"retrieve","status":"success","latency_ms":142,"chunks":[{"chunk_id":"c1","document_id":"d1","chunk_index":0,"content":"hello","score":0.91}]}\n\n';
const TOKEN_FRAME = 'event: pipeline.token\ndata: {"token":"The"}\n\n';
const DONE_FRAME =
  'event: pipeline.done\ndata: {"query_id":"11111111-1111-1111-1111-111111111111","total_latency_ms":1830}\n\n';
const ERROR_FRAME = 'event: pipeline.error\ndata: {"stage":"generate","message":"LLM provider unavailable"}\n\n';

describe("splitSseFrames", () => {
  it("parses a single complete frame with no remainder", () => {
    const { frames, rest } = splitSseFrames(STAGE_ACTIVE_FRAME);
    expect(frames).toEqual([{ event: "pipeline.stage", data: '{"stage":"retrieve","status":"active"}' }]);
    expect(rest).toBe("");
  });

  it("parses multiple frames concatenated in one buffer", () => {
    const { frames, rest } = splitSseFrames(STAGE_ACTIVE_FRAME + TOKEN_FRAME + DONE_FRAME);
    expect(frames).toHaveLength(3);
    expect(frames.map((frame) => frame.event)).toEqual(["pipeline.stage", "pipeline.token", "pipeline.done"]);
    expect(rest).toBe("");
  });

  it("holds back an incomplete trailing frame as `rest`", () => {
    const partial = 'event: pipeline.token\ndata: {"token":"Th';
    const { frames, rest } = splitSseFrames(STAGE_ACTIVE_FRAME + partial);
    expect(frames).toHaveLength(1);
    expect(rest).toBe(partial);
  });

  it("reassembles a frame split across two chunk reads once concatenated", () => {
    const chunkOne = 'event: pipeline.token\ndata: {"tok';
    const chunkTwo = 'en":"The"}\n\n';
    const first = splitSseFrames(chunkOne);
    expect(first.frames).toHaveLength(0);

    const second = splitSseFrames(first.rest + chunkTwo);
    expect(second.frames).toEqual([{ event: "pipeline.token", data: '{"token":"The"}' }]);
    expect(second.rest).toBe("");
  });

  it("ignores a blank buffer", () => {
    expect(splitSseFrames("")).toEqual({ frames: [], rest: "" });
  });
});

describe("parseSseEvent", () => {
  it("parses a pipeline.stage active event", () => {
    const { frames } = splitSseFrames(STAGE_ACTIVE_FRAME);
    const event = parseSseEvent(frames[0]!);
    expect(event).toEqual({
      event: "pipeline.stage",
      data: { stage: "retrieve", status: "active" },
    });
  });

  it("parses a pipeline.stage success event with latency and chunks", () => {
    const { frames } = splitSseFrames(STAGE_SUCCESS_FRAME);
    const event = parseSseEvent(frames[0]!);
    expect(event?.event).toBe("pipeline.stage");
    if (event?.event === "pipeline.stage") {
      expect(event.data.latency_ms).toBe(142);
      expect(event.data.chunks).toHaveLength(1);
      expect(event.data.chunks?.[0]?.chunk_id).toBe("c1");
    }
  });

  it("accepts Pydantic-style null optional fields on retrieve success (does not drop chunks)", () => {
    const frame =
      'event: pipeline.stage\ndata: {"stage":"retrieve","status":"success","latency_ms":142,"chunks":[{"chunk_id":"c1","document_id":"d1","chunk_index":0,"content":"hello","score":0.91,"document_title":null}],"low_confidence":null,"context":null,"assembled_context_tokens":null,"system_prompt":null,"retrieval_min_score":null,"max_context_tokens":null,"top_k":null}\n\n';
    const { frames } = splitSseFrames(frame);
    const event = parseSseEvent(frames[0]!);
    expect(event?.event).toBe("pipeline.stage");
    if (event?.event === "pipeline.stage") {
      expect(event.data.chunks).toHaveLength(1);
      expect(event.data.chunks?.[0]?.document_title).toBeNull();
    }
  });

  it("parses a pipeline.token event", () => {
    const { frames } = splitSseFrames(TOKEN_FRAME);
    expect(parseSseEvent(frames[0]!)).toEqual({ event: "pipeline.token", data: { token: "The" } });
  });

  it("parses a pipeline.done event", () => {
    const { frames } = splitSseFrames(DONE_FRAME);
    expect(parseSseEvent(frames[0]!)).toEqual({
      event: "pipeline.done",
      data: { query_id: "11111111-1111-1111-1111-111111111111", total_latency_ms: 1830 },
    });
  });

  it("parses a pipeline.error event", () => {
    const { frames } = splitSseFrames(ERROR_FRAME);
    expect(parseSseEvent(frames[0]!)).toEqual({
      event: "pipeline.error",
      data: { stage: "generate", message: "LLM provider unavailable" },
    });
  });

  it("returns null for malformed JSON instead of throwing", () => {
    const { frames } = splitSseFrames("event: pipeline.token\ndata: {not json}\n\n");
    expect(parseSseEvent(frames[0]!)).toBeNull();
  });

  it("returns null for an event name outside the pipeline contract", () => {
    const { frames } = splitSseFrames('event: unknown.event\ndata: {"foo":"bar"}\n\n');
    expect(parseSseEvent(frames[0]!)).toBeNull();
  });

  it("returns null when the payload doesn't match the event's schema", () => {
    const { frames } = splitSseFrames('event: pipeline.token\ndata: {"wrongField":"The"}\n\n');
    expect(parseSseEvent(frames[0]!)).toBeNull();
  });
});
