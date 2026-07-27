from __future__ import annotations

from app.context import assemble_context, enforce_token_budget, filter_by_confidence
from app.retrieval import RetrievedChunk


def _chunk(chunk_id: str, score: float, content: str = "x", index: int = 0, title: str | None = None) -> RetrievedChunk:
    return RetrievedChunk(
        chunk_id=chunk_id,
        document_id="doc-1",
        chunk_index=index,
        content=content,
        score=score,
        document_title=title,
    )


def test_filter_by_confidence_drops_chunks_below_min_score() -> None:
    chunks = [_chunk("c1", 0.9), _chunk("c2", 0.4), _chunk("c3", 0.5)]

    kept = filter_by_confidence(chunks, min_score=0.5)

    assert [c.chunk_id for c in kept] == ["c1", "c3"]


def test_enforce_token_budget_keeps_everything_under_budget() -> None:
    chunks = [_chunk("c1", 0.9, content="a" * 40), _chunk("c2", 0.8, content="b" * 40)]

    kept = enforce_token_budget(chunks, max_tokens=1000)

    assert [c.chunk_id for c in kept] == ["c1", "c2"]


def test_enforce_token_budget_drops_lowest_score_first() -> None:
    # ~40 chars / 4 == 10 tokens per chunk.
    chunks = [
        _chunk("high", 0.9, content="a" * 40),
        _chunk("mid", 0.6, content="b" * 40),
        _chunk("low", 0.2, content="c" * 40),
    ]

    kept = enforce_token_budget(chunks, max_tokens=20)

    kept_ids = {c.chunk_id for c in kept}
    assert "low" not in kept_ids
    assert "high" in kept_ids


def test_assemble_context_flags_low_confidence_when_nothing_clears_threshold() -> None:
    chunks = [_chunk("c1", 0.1), _chunk("c2", 0.2)]

    result = assemble_context(chunks, min_score=0.5, max_context_tokens=1000)

    assert result.low_confidence is True
    assert result.context == ""
    assert result.used_chunks == []


def test_assemble_context_preserves_chunk_index_and_document_title_citations() -> None:
    chunks = [_chunk("c1", 0.9, content="hello world", index=3, title="My Doc")]

    result = assemble_context(chunks, min_score=0.5, max_context_tokens=1000)

    assert result.low_confidence is False
    assert "[chunk 3 | My Doc]" in result.context
    assert "hello world" in result.context


def test_assemble_context_falls_back_to_document_id_when_title_missing() -> None:
    chunks = [_chunk("c1", 0.9, content="hello", index=0, title=None)]
    chunks[0] = chunks[0].model_copy(update={"document_id": "doc-42"})

    result = assemble_context(chunks, min_score=0.5, max_context_tokens=1000)

    assert "[chunk 0 | doc-42]" in result.context
