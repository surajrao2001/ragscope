from __future__ import annotations

import pytest

from app.config import get_settings
from app.retrieval import (
    DEFAULT_TOP_K,
    TOP_K_QUERY,
    FakeRetriever,
    PgVectorRetriever,
    RetrievedChunk,
    get_retriever,
)


def test_top_k_query_scopes_to_owning_user_and_ready_documents() -> None:
    """Security regression guard: retrieval must never be answerable for
    documents the caller doesn't own, or documents that aren't `ready` yet."""
    normalized = " ".join(TOP_K_QUERY.split())

    assert "JOIN documents d ON d.id = document_chunks.document_id" in normalized
    assert "d.user_id = $2::uuid" in normalized
    assert "d.status = 'ready'" in normalized
    # Optional document_id filter is preserved (param 3), ordered/limited by
    # cosine distance with a bound top-k (param 4).
    assert "document_chunks.document_id = $3::uuid" in normalized
    assert "LIMIT $4" in normalized


class _FakeRow(dict):
    def __getitem__(self, key):
        return dict.__getitem__(self, key)


class _FakeConnection:
    def __init__(self, rows: list[dict]) -> None:
        self._rows = rows
        self.calls: list[tuple] = []

    async def fetch(self, query, *params):
        self.calls.append((query, params))
        return [_FakeRow(row) for row in self._rows]


class _FakeAcquireCtx:
    def __init__(self, connection: _FakeConnection) -> None:
        self._connection = connection

    async def __aenter__(self):
        return self._connection

    async def __aexit__(self, *exc_info):
        return False


class _FakePool:
    def __init__(self, connection: _FakeConnection) -> None:
        self._connection = connection

    def acquire(self):
        return _FakeAcquireCtx(self._connection)


@pytest.mark.asyncio
async def test_pgvector_retriever_passes_user_id_and_maps_rows() -> None:
    connection = _FakeConnection(
        rows=[
            {
                "chunk_id": "c1",
                "document_id": "d1",
                "chunk_index": 0,
                "content": "hello",
                "document_title": "My Doc",
                "score": 0.87,
            }
        ]
    )
    retriever = PgVectorRetriever(database_url="postgresql://unused")
    retriever._pool = _FakePool(connection)  # bypass real asyncpg.create_pool

    results = await retriever.top_k([0.1, 0.2], user_id="user-1", k=3, document_id="doc-9")

    assert len(results) == 1
    assert results[0] == RetrievedChunk(
        chunk_id="c1",
        document_id="d1",
        chunk_index=0,
        content="hello",
        score=0.87,
        document_title="My Doc",
    )

    (query, params) = connection.calls[0]
    assert query is TOP_K_QUERY
    _vector_literal, user_id, document_id, k = params
    assert user_id == "user-1"
    assert document_id == "doc-9"
    assert k == 3


@pytest.mark.asyncio
async def test_pgvector_retriever_rejects_missing_user_id() -> None:
    retriever = PgVectorRetriever(database_url="postgresql://unused")

    with pytest.raises(ValueError):
        await retriever.top_k([0.1], user_id="", k=DEFAULT_TOP_K)


@pytest.mark.asyncio
async def test_fake_retriever_respects_top_k_limit() -> None:
    fixed = [
        RetrievedChunk(chunk_id=f"c{i}", document_id="d1", chunk_index=i, content="x", score=0.9)
        for i in range(5)
    ]
    retriever = FakeRetriever(fixed_results=fixed)

    results = await retriever.top_k([0.1], user_id="user-1", k=2)

    assert len(results) == 2


@pytest.mark.asyncio
async def test_pgvector_retriever_passes_null_document_id_filter() -> None:
    connection = _FakeConnection(rows=[])
    retriever = PgVectorRetriever(database_url="postgresql://unused")
    retriever._pool = _FakePool(connection)

    await retriever.top_k([0.1, 0.2], user_id="user-1", k=5, document_id=None)

    _query, params = connection.calls[0]
    _vector_literal, user_id, document_id, k = params
    assert user_id == "user-1"
    assert document_id is None
    assert k == 5


def test_get_retriever_uses_fake_without_database_url(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "")
    get_settings.cache_clear()
    assert isinstance(get_retriever(), FakeRetriever)


def test_get_retriever_uses_pgvector_when_database_url_set(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql://localhost/ragscope")
    get_settings.cache_clear()
    retriever = get_retriever()
    assert isinstance(retriever, PgVectorRetriever)
