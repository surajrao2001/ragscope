"""Embedding provider abstraction + OpenAI `text-embedding-3-small` implementation.

Kept provider-agnostic (blueprint section 11) so swapping embedding
providers later is a config change, not a rewrite.
"""
from __future__ import annotations

import hashlib
from typing import Protocol, runtime_checkable

from app.config import get_settings
from app.logging_config import get_logger

logger = get_logger(__name__)

EMBEDDING_DIMENSIONS = 1536


@runtime_checkable
class EmbeddingProvider(Protocol):
    """Provider-agnostic interface for turning text into vector embeddings."""

    async def embed(self, texts: list[str]) -> list[list[float]]:
        ...

    async def embed_one(self, text: str) -> list[float]:
        ...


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
    call -- used automatically whenever `OPENAI_API_KEY` isn't set.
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
    """Factory: OpenAI provider when `OPENAI_API_KEY` is configured, else a mock."""
    settings = get_settings()
    if settings.openai_api_key:
        return OpenAIEmbeddingProvider(api_key=settings.openai_api_key, model=settings.embedding_model)
    logger.warning("embeddings.no_api_key_using_mock_provider")
    return MockEmbeddingProvider()
