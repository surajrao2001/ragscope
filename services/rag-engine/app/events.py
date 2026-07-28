"""SSE event schema shared between FastAPI, the Next.js relay, and the browser.

Exact wire contract (blueprint section 8):

    event: pipeline.stage   data: {"stage":"retrieve","status":"active"}
    event: pipeline.stage   data: {"stage":"retrieve","status":"success","latency_ms":142,"chunks":[...]}
    event: pipeline.token   data: {"token":"The"}
    event: pipeline.done    data: {"query_id":"...","total_latency_ms":1830}
    event: pipeline.error   data: {"stage":"generate","message":"..."}
"""
from __future__ import annotations

import json
from enum import StrEnum
from typing import Annotated, Literal

from pydantic import BaseModel, Field


class PipelineStage(StrEnum):
    """Mirrors the `query_pipeline_events.stage` check constraint."""

    EMBED = "embed"
    RETRIEVE = "retrieve"
    ASSEMBLE_CONTEXT = "assemble_context"
    GENERATE = "generate"
    DONE = "done"
    ERROR = "error"


class StageStatus(StrEnum):
    """Mirrors the `query_pipeline_events.status` check constraint."""

    PENDING = "pending"
    ACTIVE = "active"
    SUCCESS = "success"
    ERROR = "error"


class RetrievedChunkPayload(BaseModel):
    """A single retrieved chunk, as surfaced to the pipeline canvas/inspector."""

    chunk_id: str
    document_id: str
    chunk_index: int
    content: str
    score: float
    document_title: str | None = None


class PipelineStageEvent(BaseModel):
    event: Literal["pipeline.stage"] = "pipeline.stage"
    stage: PipelineStage
    status: StageStatus
    latency_ms: int | None = None
    chunks: list[RetrievedChunkPayload] | None = None
    # Set on the `assemble_context` stage's success event when no retrieved
    # chunk clears `RETRIEVAL_MIN_SCORE` -- a distinct state (blueprint
    # section 21), not a generic pipeline.error.
    low_confidence: bool | None = None
    # Populated on `assemble_context` success so the Monaco context inspector
    # can show the exact prompt context the LLM would see (blueprint §8/§12).
    context: str | None = None
    assembled_context_tokens: int | None = None
    system_prompt: str | None = None
    retrieval_min_score: float | None = None
    max_context_tokens: int | None = None
    top_k: int | None = None


class PipelineTokenEvent(BaseModel):
    event: Literal["pipeline.token"] = "pipeline.token"
    token: str


class PipelineDoneEvent(BaseModel):
    event: Literal["pipeline.done"] = "pipeline.done"
    query_id: str
    total_latency_ms: int


class PipelineErrorEvent(BaseModel):
    event: Literal["pipeline.error"] = "pipeline.error"
    stage: PipelineStage
    message: str


AnyPipelineEvent = PipelineStageEvent | PipelineTokenEvent | PipelineDoneEvent | PipelineErrorEvent
"""Convenience alias for functions that accept/return any concrete event model."""

PipelineEvent = Annotated[AnyPipelineEvent, Field(discriminator="event")]
"""Discriminated union, useful for validating events deserialized off the wire."""


def to_sse(event: AnyPipelineEvent) -> str:
    """Serialize a pipeline event model into a wire-format SSE frame.

    Produces a frame of the form:
        event: <name>\\ndata: <json>\\n\\n
    """
    payload = event.model_dump(mode="json", exclude={"event"}, exclude_none=True)
    return f"event: {event.event}\ndata: {json.dumps(payload)}\n\n"
