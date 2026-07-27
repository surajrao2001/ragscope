from __future__ import annotations

import math
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.embeddings import (
    EMBEDDING_DIMENSIONS,
    GeminiEmbeddingProvider,
    MockEmbeddingProvider,
    OpenAIEmbeddingProvider,
    _l2_normalize,
    get_embedding_provider,
)
from app.orchestrator import FakeLLMProvider, GeminiLLMProvider, OpenAILLMProvider, get_llm_provider


def test_l2_normalize_unit_length() -> None:
    values = [3.0, 4.0]
    normed = _l2_normalize(values)
    assert math.isclose(math.sqrt(sum(v * v for v in normed)), 1.0)


def test_l2_normalize_zero_vector() -> None:
    assert _l2_normalize([0.0, 0.0]) == [0.0, 0.0]


@pytest.mark.asyncio
async def test_factory_picks_gemini_embedding_when_gemini_key_set(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "test-gemini-key")
    monkeypatch.setenv("OPENAI_API_KEY", "test-openai-key")

    with patch("google.genai.Client") as mock_client_cls:
        mock_client_cls.return_value = MagicMock()
        provider = get_embedding_provider()

    assert isinstance(provider, GeminiEmbeddingProvider)


@pytest.mark.asyncio
async def test_factory_picks_openai_embedding_when_only_openai_key_set(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("OPENAI_API_KEY", "test-openai-key")

    with patch("openai.AsyncOpenAI") as mock_openai:
        mock_openai.return_value = MagicMock()
        provider = get_embedding_provider()

    assert isinstance(provider, OpenAIEmbeddingProvider)


@pytest.mark.asyncio
async def test_factory_picks_mock_embedding_when_no_keys(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("OPENAI_API_KEY", "")
    provider = get_embedding_provider()
    assert isinstance(provider, MockEmbeddingProvider)


@pytest.mark.asyncio
async def test_gemini_embedding_requests_1536_and_normalizes() -> None:
    raw = [3.0] * EMBEDDING_DIMENSIONS
    embedding_item = SimpleNamespace(values=raw)

    mock_aio_models = MagicMock()
    mock_aio_models.embed_content = AsyncMock(
        return_value=SimpleNamespace(embeddings=[embedding_item])
    )
    mock_client = MagicMock()
    mock_client.aio.models = mock_aio_models

    with patch("google.genai.Client", return_value=mock_client):
        provider = GeminiEmbeddingProvider(api_key="fake", model="gemini-embedding-001")

    vectors = await provider.embed(["hello"])
    assert len(vectors) == 1
    assert len(vectors[0]) == EMBEDDING_DIMENSIONS
    assert math.isclose(math.sqrt(sum(v * v for v in vectors[0])), 1.0)

    mock_aio_models.embed_content.assert_awaited_once()
    call_kwargs = mock_aio_models.embed_content.await_args.kwargs
    assert call_kwargs["model"] == "gemini-embedding-001"
    assert call_kwargs["contents"] == ["hello"]
    assert call_kwargs["config"].output_dimensionality == EMBEDDING_DIMENSIONS


@pytest.mark.asyncio
async def test_gemini_embedding_rejects_wrong_dimension() -> None:
    embedding_item = SimpleNamespace(values=[0.1, 0.2])  # not 1536
    mock_aio_models = MagicMock()
    mock_aio_models.embed_content = AsyncMock(
        return_value=SimpleNamespace(embeddings=[embedding_item])
    )
    mock_client = MagicMock()
    mock_client.aio.models = mock_aio_models

    with patch("google.genai.Client", return_value=mock_client):
        provider = GeminiEmbeddingProvider(api_key="fake")

    with pytest.raises(RuntimeError, match="dims"):
        await provider.embed(["hello"])


@pytest.mark.asyncio
async def test_factory_picks_gemini_llm_when_gemini_key_set(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "test-gemini-key")
    monkeypatch.setenv("OPENAI_API_KEY", "test-openai-key")

    with patch("google.genai.Client") as mock_client_cls:
        mock_client_cls.return_value = MagicMock()
        provider = get_llm_provider()

    assert isinstance(provider, GeminiLLMProvider)


@pytest.mark.asyncio
async def test_factory_picks_openai_llm_when_only_openai_key_set(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("OPENAI_API_KEY", "test-openai-key")

    with patch("openai.AsyncOpenAI") as mock_openai:
        mock_openai.return_value = MagicMock()
        provider = get_llm_provider()

    assert isinstance(provider, OpenAILLMProvider)


@pytest.mark.asyncio
async def test_factory_picks_fake_llm_when_no_keys(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("OPENAI_API_KEY", "")
    provider = get_llm_provider()
    assert isinstance(provider, FakeLLMProvider)


@pytest.mark.asyncio
async def test_gemini_llm_streams_text_chunks() -> None:
    async def _fake_stream():
        yield SimpleNamespace(text="Hello ")
        yield SimpleNamespace(text=None)
        yield SimpleNamespace(text="world")

    mock_aio_models = MagicMock()
    mock_aio_models.generate_content_stream = AsyncMock(return_value=_fake_stream())
    mock_client = MagicMock()
    mock_client.aio.models = mock_aio_models

    with patch("google.genai.Client", return_value=mock_client):
        provider = GeminiLLMProvider(api_key="fake", model="gemini-2.5-flash")

    tokens = [token async for token in provider.stream_completion("sys", "user prompt")]
    assert tokens == ["Hello ", "world"]

    call_kwargs = mock_aio_models.generate_content_stream.await_args.kwargs
    assert call_kwargs["model"] == "gemini-2.5-flash"
    assert call_kwargs["contents"] == "user prompt"
    assert call_kwargs["config"].system_instruction == "sys"
