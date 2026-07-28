from __future__ import annotations

import pytest

from app.embeddings import MockEmbeddingProvider
from app.events import PipelineDoneEvent, PipelineErrorEvent, PipelineStage, PipelineStageEvent, StageStatus
from app.orchestrator import LOW_CONFIDENCE_MESSAGE, FakeLLMProvider, PipelineOrchestrator
from app.retrieval import FakeRetriever, RetrievedChunk


@pytest.mark.asyncio
async def test_pipeline_happy_path_emits_expected_event_sequence() -> None:
    fake_chunks = [
        RetrievedChunk(chunk_id="c1", document_id="d1", chunk_index=0, content="hello", score=0.9)
    ]
    orchestrator = PipelineOrchestrator(
        embedder=MockEmbeddingProvider(),
        retriever=FakeRetriever(fixed_results=fake_chunks),
        llm=FakeLLMProvider(tokens=["Hi", " there"]),
    )

    events = [
        event async for event in orchestrator.run(prompt="hello?", user_id="user-1", query_id="q-1")
    ]

    stage_sequence = [(e.stage, e.status) for e in events if isinstance(e, PipelineStageEvent)]
    assert stage_sequence == [
        (PipelineStage.EMBED, StageStatus.ACTIVE),
        (PipelineStage.EMBED, StageStatus.SUCCESS),
        (PipelineStage.RETRIEVE, StageStatus.ACTIVE),
        (PipelineStage.RETRIEVE, StageStatus.SUCCESS),
        (PipelineStage.ASSEMBLE_CONTEXT, StageStatus.ACTIVE),
        (PipelineStage.ASSEMBLE_CONTEXT, StageStatus.SUCCESS),
        (PipelineStage.GENERATE, StageStatus.ACTIVE),
        (PipelineStage.GENERATE, StageStatus.SUCCESS),
    ]

    tokens = [e.token for e in events if hasattr(e, "token")]
    assert tokens == ["Hi", " there"]

    done_events = [e for e in events if isinstance(e, PipelineDoneEvent)]
    assert len(done_events) == 1
    assert done_events[0].query_id == "q-1"
    assert done_events[0].total_latency_ms >= 0


@pytest.mark.asyncio
async def test_pipeline_retrieve_failure_emits_typed_error_and_stops() -> None:
    class ExplodingRetriever:
        async def top_k(self, query_embedding, user_id, k=5, document_id=None):
            raise RuntimeError("db unavailable")

    orchestrator = PipelineOrchestrator(
        embedder=MockEmbeddingProvider(),
        retriever=ExplodingRetriever(),
        llm=FakeLLMProvider(),
    )

    events = [
        event async for event in orchestrator.run(prompt="hello?", user_id="user-1", query_id="q-2")
    ]

    errors = [e for e in events if isinstance(e, PipelineErrorEvent)]
    assert len(errors) == 1
    assert errors[0].stage == PipelineStage.RETRIEVE
    assert "db unavailable" in errors[0].message
    # Pipeline must stop after the error -- no generate stage should run.
    assert not any(
        isinstance(e, PipelineStageEvent) and e.stage == PipelineStage.GENERATE for e in events
    )
    assert not any(isinstance(e, PipelineDoneEvent) for e in events)


@pytest.mark.asyncio
async def test_pipeline_low_confidence_skips_generation_with_distinct_message() -> None:
    """A retrieval whose best score is below the confidence threshold must not
    fall through to a normal LLM call -- it's a distinct, explained state
    (blueprint section 21), not a generic failure."""
    weak_chunk = RetrievedChunk(
        chunk_id="c1", document_id="d1", chunk_index=0, content="barely related", score=0.1
    )
    orchestrator = PipelineOrchestrator(
        embedder=MockEmbeddingProvider(),
        retriever=FakeRetriever(fixed_results=[weak_chunk]),
        llm=FakeLLMProvider(tokens=["should ", "not ", "run"]),
    )

    events = [
        event async for event in orchestrator.run(prompt="hello?", user_id="user-1", query_id="q-3")
    ]

    assemble_events = [
        e
        for e in events
        if isinstance(e, PipelineStageEvent) and e.stage == PipelineStage.ASSEMBLE_CONTEXT
    ]
    success_event = next(e for e in assemble_events if e.status == StageStatus.SUCCESS)
    assert success_event.low_confidence is True

    # Generate stage must never run, and no pipeline.error is emitted --
    # this is a normal, typed outcome.
    assert not any(
        isinstance(e, PipelineStageEvent) and e.stage == PipelineStage.GENERATE for e in events
    )
    assert not any(isinstance(e, PipelineErrorEvent) for e in events)

    tokens = [e.token for e in events if hasattr(e, "token")]
    assert tokens == [LOW_CONFIDENCE_MESSAGE]

    done_events = [e for e in events if isinstance(e, PipelineDoneEvent)]
    assert len(done_events) == 1


@pytest.mark.asyncio
async def test_pipeline_passes_user_id_through_to_retriever_for_ownership_scoping() -> None:
    seen_user_ids: list[str] = []

    class RecordingRetriever:
        async def top_k(self, query_embedding, user_id, k=5, document_id=None):
            seen_user_ids.append(user_id)
            return []

    orchestrator = PipelineOrchestrator(
        embedder=MockEmbeddingProvider(),
        retriever=RecordingRetriever(),
        llm=FakeLLMProvider(),
    )

    _ = [
        event
        async for event in orchestrator.run(prompt="hello?", user_id="user-42", query_id="q-4")
    ]

    assert seen_user_ids == ["user-42"]
