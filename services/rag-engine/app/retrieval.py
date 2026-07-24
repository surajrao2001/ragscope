"""pgvector-backed top-k cosine retrieval over `document_chunks`.

Connects to Supabase Postgres (with the `pgvector` extension) via
`DATABASE_URL`. Query helpers are ready to run against the schema defined
in the blueprint (section 6); `FakeRetriever` stands in for local dev/tests
without a live database.
"""
from __future__ import annotations

from typing import Protocol, runtime_checkable

from pydantic import BaseModel

from app.config import get_settings
from app.logging_config import get_logger

logger = get_logger(__name__)

DEFAULT_TOP_K = 5

# `embedding <=> $1` is pgvector's cosine-distance operator; converting to a
# similarity score (1 - distance) matches the [-1, 1] cosine-similarity
# convention used by the pipeline canvas/inspector.
TOP_K_QUERY = """
    SELECT
        id AS chunk_id,
        document_id,
        chunk_index,
        content,
        1 - (embedding <=> $1::vector) AS score
    FROM document_chunks
    WHERE ($2::uuid IS NULL OR document_id = $2::uuid)
    ORDER BY embedding <=> $1::vector
    LIMIT $3;
"""


class RetrievedChunk(BaseModel):
    chunk_id: str
    document_id: str
    chunk_index: int
    content: str
    score: float


@runtime_checkable
class Retriever(Protocol):
    """Provider-agnostic interface for top-k vector similarity search."""

    async def top_k(
        self,
        query_embedding: list[float],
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
        k: int = DEFAULT_TOP_K,
        document_id: str | None = None,
    ) -> list[RetrievedChunk]:
        pool = await self._get_pool()
        vector_literal = _to_pgvector_literal(query_embedding)
        async with pool.acquire() as connection:
            rows = await connection.fetch(TOP_K_QUERY, vector_literal, document_id, k)
        return [
            RetrievedChunk(
                chunk_id=str(row["chunk_id"]),
                document_id=str(row["document_id"]),
                chunk_index=row["chunk_index"],
                content=row["content"],
                score=float(row["score"]),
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
        k: int = DEFAULT_TOP_K,
        document_id: str | None = None,
    ) -> list[RetrievedChunk]:
        return self._fixed_results[:k]


def _to_pgvector_literal(embedding: list[float]) -> str:
    """Format a Python float list as a pgvector input literal, e.g. `[0.1,0.2]`."""
    return "[" + ",".join(f"{value:.8f}" for value in embedding) + "]"


def get_retriever() -> Retriever:
    """Factory: pgvector retriever when `DATABASE_URL` is configured, else a fake."""
    settings = get_settings()
    if settings.database_url:
        return PgVectorRetriever(database_url=settings.database_url)
    logger.warning("retrieval.no_database_url_using_fake_retriever")
    return FakeRetriever()
