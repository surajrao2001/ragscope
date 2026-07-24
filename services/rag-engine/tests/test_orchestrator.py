from __future__ import annotations

import pytest

from app.embeddings import MockEmbeddingProvider
from app.events import PipelineDoneEvent, PipelineErrorEvent, PipelineStage, PipelineStageEvent, StageStatus
from app.orchestrator import FakeLLMProvider, PipelineOrchestrator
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

    events = [event async for event in orchestrator.run(prompt="hello?", query_id="q-1")]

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
        async def top_k(self, query_embedding, k=5, document_id=None):
            raise RuntimeError("db unavailable")

    orchestrator = PipelineOrchestrator(
        embedder=MockEmbeddingProvider(),
        retriever=ExplodingRetriever(),
        llm=FakeLLMProvider(),
    )

    events = [event async for event in orchestrator.run(prompt="hello?", query_id="q-2")]

    errors = [e for e in events if isinstance(e, PipelineErrorEvent)]
    assert len(errors) == 1
    assert errors[0].stage == PipelineStage.RETRIEVE
    assert "db unavailable" in errors[0].message
    # Pipeline must stop after the error -- no generate stage should run.
    assert not any(
        isinstance(e, PipelineStageEvent) and e.stage == PipelineStage.GENERATE for e in events
    )
    assert not any(isinstance(e, PipelineDoneEvent) for e in events)
