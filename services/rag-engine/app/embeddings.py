"""Embedding provider abstraction + Gemini / OpenAI / mock implementations.

Kept provider-agnostic (blueprint section 11) so swapping embedding
providers is a config change, not a rewrite. Factory priority:
Gemini → OpenAI → deterministic mock.
"""
from __future__ import annotations

import hashlib
import math
from typing import Protocol, runtime_checkable

from app.config import get_settings
from app.logging_config import get_logger

logger = get_logger(__name__)

# Matches `document_chunks.embedding vector(1536)` in 001_initial.sql.
# Gemini `gemini-embedding-001` requests this via output_dimensionality.
EMBEDDING_DIMENSIONS = 1536


@runtime_checkable
class EmbeddingProvider(Protocol):
    """Provider-agnostic interface for turning text into vector embeddings."""

    async def embed(self, texts: list[str]) -> list[list[float]]:
        ...

    async def embed_one(self, text: str) -> list[float]:
        ...


def _l2_normalize(values: list[float]) -> list[float]:
    """Unit-length normalize a vector (required for gemini-embedding-001 @ <3072 dims)."""
    norm = math.sqrt(sum(v * v for v in values))
    if norm == 0.0:
        return values
    return [v / norm for v in values]


class GeminiEmbeddingProvider:
    """Embeds text via Gemini `gemini-embedding-001` at 1536 dims (pgvector-compatible).

    Requests `output_dimensionality=1536` and L2-normalizes each vector, as
    Google requires for non-3072 Matryoshka truncations of this model.
    """

    def __init__(
        self,
        api_key: str,
        model: str = "gemini-embedding-001",
        dimensions: int = EMBEDDING_DIMENSIONS,
    ) -> None:
        from app.http import create_genai_client

        self._client = create_genai_client(api_key)
        self._model = model
        self._dimensions = dimensions

    async def embed(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        from google.genai import types

        response = await self._client.aio.models.embed_content(
            model=self._model,
            contents=texts,
            config=types.EmbedContentConfig(output_dimensionality=self._dimensions),
        )
        embeddings = response.embeddings or []
        if len(embeddings) != len(texts):
            raise RuntimeError(
                f"Gemini embed returned {len(embeddings)} vectors for {len(texts)} texts"
            )
        vectors: list[list[float]] = []
        for item in embeddings:
            values = list(item.values or [])
            if len(values) != self._dimensions:
                raise RuntimeError(
                    f"Gemini embed returned {len(values)} dims; expected {self._dimensions}"
                )
            vectors.append(_l2_normalize(values))
        return vectors

    async def embed_one(self, text: str) -> list[float]:
        vectors = await self.embed([text])
        return vectors[0]


class OpenAIEmbeddingProvider:
    """Embeds text via OpenAI's `text-embedding-3-small` model (1536 dims)."""

    def __init__(self, api_key: str, model: str = "text-embedding-3-small") -> None:
        from openai import AsyncOpenAI

        self._client = AsyncOpenAI(api_key=api_key)
        self._model = model

    async def embed(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        response = await self._client.embeddings.create(model=self._model, input=texts)
        return [item.embedding for item in response.data]

    async def embed_one(self, text: str) -> list[float]:
        vectors = await self.embed([text])
        return vectors[0]


class MockEmbeddingProvider:
    """Deterministic, network-free embedding stand-in for local dev/tests.

    Derives a stable pseudo-embedding from a SHA-256 hash of the input text,
    so identical text always maps to an identical vector without any API
    call -- used automatically whenever no real API key is set.
    """

    def __init__(self, dimensions: int = EMBEDDING_DIMENSIONS) -> None:
        self._dimensions = dimensions

    async def embed(self, texts: list[str]) -> list[list[float]]:
        return [await self.embed_one(text) for text in texts]

    async def embed_one(self, text: str) -> list[float]:
        digest = hashlib.sha256(text.encode("utf-8")).digest()
        repeat_count = (self._dimensions // len(digest)) + 1
        raw_bytes = (digest * repeat_count)[: self._dimensions]
        return [(byte / 255.0) * 2 - 1 for byte in raw_bytes]


def get_embedding_provider() -> EmbeddingProvider:
    """Factory: Gemini → OpenAI → mock, logging which provider is active."""
    settings = get_settings()
    if settings.gemini_api_key:
        logger.info(
            "embeddings.using_gemini_provider",
            model=settings.gemini_embedding_model,
            dimensions=EMBEDDING_DIMENSIONS,
        )
        return GeminiEmbeddingProvider(
            api_key=settings.gemini_api_key,
            model=settings.gemini_embedding_model,
        )
    if settings.openai_api_key:
        logger.info(
            "embeddings.using_openai_provider",
            model=settings.embedding_model,
        )
        return OpenAIEmbeddingProvider(
            api_key=settings.openai_api_key,
            model=settings.embedding_model,
        )
    logger.warning("embeddings.no_api_key_using_mock_provider")
    return MockEmbeddingProvider()
