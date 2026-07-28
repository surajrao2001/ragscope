from __future__ import annotations

import json

from app.events import (
    PipelineDoneEvent,
    PipelineErrorEvent,
    PipelineStage,
    PipelineStageEvent,
    PipelineTokenEvent,
    RetrievedChunkPayload,
    StageStatus,
    to_sse,
)


def test_pipeline_stage_event_matches_blueprint_contract() -> None:
    event = PipelineStageEvent(stage=PipelineStage.RETRIEVE, status=StageStatus.ACTIVE)

    frame = to_sse(event)

    assert frame.startswith("event: pipeline.stage\n")
    data_line = frame.splitlines()[1]
    payload = json.loads(data_line.removeprefix("data: "))
    assert payload == {
        "stage": "retrieve",
        "status": "active",
        "latency_ms": None,
        "chunks": None,
        "low_confidence": None,
        "context": None,
        "assembled_context_tokens": None,
        "system_prompt": None,
        "retrieval_min_score": None,
        "max_context_tokens": None,
        "top_k": None,
    }


def test_pipeline_stage_event_with_chunks_and_latency() -> None:
    event = PipelineStageEvent(
        stage=PipelineStage.RETRIEVE,
        status=StageStatus.SUCCESS,
        latency_ms=142,
        chunks=[
            RetrievedChunkPayload(
                chunk_id="c1", document_id="d1", chunk_index=0, content="hello", score=0.91
            )
        ],
    )

    payload = json.loads(to_sse(event).splitlines()[1].removeprefix("data: "))

    assert payload["latency_ms"] == 142
    assert payload["chunks"] == [
        {
            "chunk_id": "c1",
            "document_id": "d1",
            "chunk_index": 0,
            "content": "hello",
            "score": 0.91,
            "document_title": None,
        }
    ]


def test_pipeline_token_event_shape() -> None:
    event = PipelineTokenEvent(token="The")

    frame = to_sse(event)

    assert frame == 'event: pipeline.token\ndata: {"token": "The"}\n\n'


def test_pipeline_done_event_shape() -> None:
    event = PipelineDoneEvent(query_id="q-123", total_latency_ms=1830)

    payload = json.loads(to_sse(event).splitlines()[1].removeprefix("data: "))

    assert payload == {"query_id": "q-123", "total_latency_ms": 1830}


def test_pipeline_error_event_shape() -> None:
    event = PipelineErrorEvent(stage=PipelineStage.GENERATE, message="LLM provider timed out")

    frame = to_sse(event)

    assert frame.startswith("event: pipeline.error\n")
    payload = json.loads(frame.splitlines()[1].removeprefix("data: "))
    assert payload == {"stage": "generate", "message": "LLM provider timed out"}


def test_sse_frame_ends_with_blank_line_terminator() -> None:
    event = PipelineTokenEvent(token="x")

    frame = to_sse(event)

    assert frame.endswith("\n\n")
    assert frame.count("\n\n") == 1
