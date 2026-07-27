"""pgvector-backed top-k cosine retrieval over `document_chunks`.

Connects to Supabase Postgres (with the `pgvector` extension) via
`DATABASE_URL`. Query helpers are ready to run against the schema defined
in the blueprint (section 6); `FakeRetriever` stands in for local dev/tests
without a live database.

Every query is scoped to the caller's `user_id` via a `documents` join
(blueprint section 13: never trust the app layer alone for ownership) --
without it, any valid JWT could search across every user's chunks by
omitting `document_id`. Only `ready` documents are searchable: a document
mid-ingestion (or one that failed) has no business surfacing partial or
stale chunks in a query.
"""
from __future__ import annotations

from typing import Protocol, runtime_checkable

from pydantic import BaseModel

from app.config import get_settings
from app.logging_config import get_logger
from app.pgvector import to_pgvector_literal

logger = get_logger(__name__)

DEFAULT_TOP_K = 5

# `embedding <=> $1` is pgvector's cosine-distance operator; converting to a
# similarity score (1 - distance) matches the [-1, 1] cosine-similarity
# convention used by the pipeline canvas/inspector. Joining `documents`
# enforces per-user ownership and excludes documents that aren't `ready`
# (still processing, or failed ingestion).
TOP_K_QUERY = """
    SELECT
        document_chunks.id AS chunk_id,
        document_chunks.document_id AS document_id,
        document_chunks.chunk_index AS chunk_index,
        document_chunks.content AS content,
        d.title AS document_title,
        1 - (document_chunks.embedding <=> $1::vector) AS score
    FROM document_chunks
    JOIN documents d ON d.id = document_chunks.document_id
    WHERE d.user_id = $2::uuid
      AND d.status = 'ready'
      AND ($3::uuid IS NULL OR document_chunks.document_id = $3::uuid)
    ORDER BY document_chunks.embedding <=> $1::vector
    LIMIT $4;
"""


class RetrievedChunk(BaseModel):
    chunk_id: str
    document_id: str
    chunk_index: int
    content: str
    score: float
    document_title: str | None = None


@runtime_checkable
class Retriever(Protocol):
    """Provider-agnostic interface for top-k vector similarity search."""

    async def top_k(
        self,
        query_embedding: list[float],
        user_id: str,
        k: int = DEFAULT_TOP_K,
        document_id: str | None = None,
    ) -> list[RetrievedChunk]:
        ...


class PgVectorRetriever:
    """Cosine-similarity top-k search against Supabase Postgres + pgvector."""

    def __init__(self, database_url: str) -> None:
        self._database_url = database_url
        self._pool = None

    async def _get_pool(self):
        if self._pool is None:
            import asyncpg

            self._pool = await asyncpg.create_pool(self._database_url)
        return self._pool

    async def top_k(
        self,
        query_embedding: list[float],
        user_id: str,
        k: int = DEFAULT_TOP_K,
        document_id: str | None = None,
    ) -> list[RetrievedChunk]:
        if not user_id:
            # Defense in depth: never let a missing user_id silently fall
            # through to an unscoped query.
            raise ValueError("top_k requires a user_id to scope retrieval to owned documents")
        pool = await self._get_pool()
        vector_literal = to_pgvector_literal(query_embedding)
        async with pool.acquire() as connection:
            rows = await connection.fetch(TOP_K_QUERY, vector_literal, user_id, document_id, k)
        return [
            RetrievedChunk(
                chunk_id=str(row["chunk_id"]),
                document_id=str(row["document_id"]),
                chunk_index=row["chunk_index"],
                content=row["content"],
                score=float(row["score"]),
                document_title=row["document_title"],
            )
            for row in rows
        ]

    async def close(self) -> None:
        if self._pool is not None:
            await self._pool.close()
            self._pool = None


class FakeRetriever:
    """In-memory retriever for tests / local dev without a live Postgres instance."""

    def __init__(self, fixed_results: list[RetrievedChunk] | None = None) -> None:
        self._fixed_results = fixed_results or []

    async def top_k(
        self,
        query_embedding: list[float],
        user_id: str,
        k: int = DEFAULT_TOP_K,
        document_id: str | None = None,
    ) -> list[RetrievedChunk]:
        return self._fixed_results[:k]


def get_retriever() -> Retriever:
    """Factory: pgvector retriever when `DATABASE_URL` is configured, else a fake."""
    settings = get_settings()
    if settings.database_url:
        return PgVectorRetriever(database_url=settings.database_url)
    logger.warning("retrieval.no_database_url_using_fake_retriever")
    return FakeRetriever()
