"""LLM provider interface + pipeline orchestration that emits SSE events.

`LLMProvider` is deliberately provider-agnostic (blueprint section 11) so
swapping providers is a config change, not a rewrite. Factory priority:
Gemini → OpenAI → fake. `PipelineOrchestrator` wires embed -> retrieve ->
assemble_context -> generate together, wrapping each stage so a failure
emits a typed `pipeline.error` event identifying exactly which stage broke
(section 21).
"""
from __future__ import annotations

import time
import uuid
from collections.abc import AsyncIterator
from typing import Protocol, runtime_checkable

from app.config import get_settings
from app.context import assemble_context, estimate_tokens
from app.embeddings import EmbeddingProvider, get_embedding_provider
from app.events import (
    AnyPipelineEvent,
    PipelineDoneEvent,
    PipelineErrorEvent,
    PipelineStage,
    PipelineStageEvent,
    PipelineTokenEvent,
    RetrievedChunkPayload,
    StageStatus,
)
from app.logging_config import get_logger
from app.retrieval import RetrievedChunk, Retriever, get_retriever

logger = get_logger(__name__)

SYSTEM_PROMPT = (
    "You are the RAG Workbench assistant. Answer only using the provided "
    "context chunks and cite the chunk index for each claim you make. If the "
    "context does not contain enough information to answer confidently, say "
    "you don't know instead of guessing."
)

LOW_CONFIDENCE_MESSAGE = (
    "I don't have enough confident information in your documents to answer "
    "that. Try rephrasing the question, or check that the relevant document "
    "has finished processing."
)

DEFAULT_TOP_K = 5


@runtime_checkable
class LLMProvider(Protocol):
    """Provider-agnostic interface for streaming chat completions."""

    def stream_completion(self, system_prompt: str, user_prompt: str) -> AsyncIterator[str]:
        ...


class GeminiLLMProvider:
    """Streams chat completions from Gemini (`gemini-3.5-flash` by default)."""

    def __init__(self, api_key: str, model: str = "gemini-3.5-flash") -> None:
        from app.http import create_genai_client

        self._client = create_genai_client(api_key)
        self._model = model

    async def stream_completion(self, system_prompt: str, user_prompt: str) -> AsyncIterator[str]:
        from google.genai import types

        stream = await self._client.aio.models.generate_content_stream(
            model=self._model,
            contents=user_prompt,
            config=types.GenerateContentConfig(system_instruction=system_prompt),
        )
        async for chunk in stream:
            text = getattr(chunk, "text", None)
            if text:
                yield text


class OpenAILLMProvider:
    """Streams chat completions from OpenAI's `gpt-4o-mini`."""

    def __init__(self, api_key: str, model: str = "gpt-4o-mini") -> None:
        from openai import AsyncOpenAI

        self._client = AsyncOpenAI(api_key=api_key)
        self._model = model

    async def stream_completion(self, system_prompt: str, user_prompt: str) -> AsyncIterator[str]:
        stream = await self._client.chat.completions.create(
            model=self._model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            stream=True,
        )
        async for chunk in stream:
            if not chunk.choices:
                continue
            delta = chunk.choices[0].delta.content
            if delta:
                yield delta


class FakeLLMProvider:
    """Deterministic canned-token streamer for local dev/tests without an API key."""

    def __init__(self, tokens: list[str] | None = None) -> None:
        self._tokens = tokens or ["This ", "is ", "a ", "mock ", "response."]

    async def stream_completion(self, system_prompt: str, user_prompt: str) -> AsyncIterator[str]:
        for token in self._tokens:
            yield token


def get_llm_provider() -> LLMProvider:
    """Factory: Gemini → OpenAI → fake, logging which provider is active."""
    settings = get_settings()
    if settings.gemini_api_key:
        logger.info("orchestrator.using_gemini_llm_provider", model=settings.gemini_llm_model)
        return GeminiLLMProvider(api_key=settings.gemini_api_key, model=settings.gemini_llm_model)
    if settings.openai_api_key:
        logger.info("orchestrator.using_openai_llm_provider", model=settings.llm_model)
        return OpenAILLMProvider(api_key=settings.openai_api_key, model=settings.llm_model)
    logger.warning("orchestrator.no_api_key_using_fake_llm_provider")
    return FakeLLMProvider()


def _elapsed_ms(start: float) -> int:
    return int((time.perf_counter() - start) * 1000)


class PipelineOrchestrator:
    """Runs embed -> retrieve -> assemble_context -> generate, yielding SSE events.

    All dependencies (`embedder`, `retriever`, `llm`) are injectable so the
    pipeline can be exercised in tests with fakes -- e.g. `FakeRetriever` +
    `FakeLLMProvider` -- without any network access or a live database.
    """

    def __init__(
        self,
        embedder: EmbeddingProvider | None = None,
        retriever: Retriever | None = None,
        llm: LLMProvider | None = None,
        top_k: int = DEFAULT_TOP_K,
    ) -> None:
        self._embedder = embedder or get_embedding_provider()
        self._retriever = retriever or get_retriever()
        self._llm = llm or get_llm_provider()
        self._top_k = top_k

    async def run(
        self,
        prompt: str,
        user_id: str,
        query_id: str | None = None,
        document_id: str | None = None,
    ) -> AsyncIterator[AnyPipelineEvent]:
        query_id = query_id or str(uuid.uuid4())
        settings = get_settings()
        pipeline_start = time.perf_counter()

        query_embedding = None
        async for event in self._run_stage(PipelineStage.EMBED):
            yield event
        try:
            stage_start = time.perf_counter()
            query_embedding = await self._embedder.embed_one(prompt)
        except Exception as exc:  # noqa: BLE001 - surfaced as a typed pipeline.error event
            logger.exception("pipeline.embed_failed", query_id=query_id)
            yield PipelineErrorEvent(stage=PipelineStage.EMBED, message=str(exc))
            return
        yield PipelineStageEvent(
            stage=PipelineStage.EMBED, status=StageStatus.SUCCESS, latency_ms=_elapsed_ms(stage_start)
        )

        chunks: list[RetrievedChunk] = []
        async for event in self._run_stage(PipelineStage.RETRIEVE):
            yield event
        try:
            stage_start = time.perf_counter()
            chunks = await self._retriever.top_k(
                query_embedding, user_id=user_id, k=self._top_k, document_id=document_id
            )
        except Exception as exc:  # noqa: BLE001
            logger.exception("pipeline.retrieve_failed", query_id=query_id)
            yield PipelineErrorEvent(stage=PipelineStage.RETRIEVE, message=str(exc))
            return
        yield PipelineStageEvent(
            stage=PipelineStage.RETRIEVE,
            status=StageStatus.SUCCESS,
            latency_ms=_elapsed_ms(stage_start),
            chunks=[
                RetrievedChunkPayload(
                    chunk_id=chunk.chunk_id,
                    document_id=chunk.document_id,
                    chunk_index=chunk.chunk_index,
                    content=chunk.content,
                    score=chunk.score,
                    document_title=chunk.document_title,
                )
                for chunk in chunks
            ],
        )

        async for event in self._run_stage(PipelineStage.ASSEMBLE_CONTEXT):
            yield event
        try:
            stage_start = time.perf_counter()
            context_result = assemble_context(
                chunks, settings.retrieval_min_score, settings.max_context_tokens
            )
            user_prompt = f"Context:\n{context_result.context}\n\nQuestion: {prompt}"
        except Exception as exc:  # noqa: BLE001
            logger.exception("pipeline.assemble_context_failed", query_id=query_id)
            yield PipelineErrorEvent(stage=PipelineStage.ASSEMBLE_CONTEXT, message=str(exc))
            return
        yield PipelineStageEvent(
            stage=PipelineStage.ASSEMBLE_CONTEXT,
            status=StageStatus.SUCCESS,
            latency_ms=_elapsed_ms(stage_start),
            low_confidence=context_result.low_confidence,
            context=context_result.context,
            assembled_context_tokens=estimate_tokens(context_result.context),
            system_prompt=SYSTEM_PROMPT,
            retrieval_min_score=settings.retrieval_min_score,
            max_context_tokens=settings.max_context_tokens,
            top_k=self._top_k,
        )

        if context_result.low_confidence:
            # Distinct, explained state (blueprint section 21): no chunk
            # cleared the confidence threshold, so skip the LLM call
            # entirely rather than risk a hallucinated answer or a generic
            # failure.
            logger.info("pipeline.low_confidence", query_id=query_id, chunk_count=len(chunks))
            yield PipelineTokenEvent(token=LOW_CONFIDENCE_MESSAGE)
            yield PipelineDoneEvent(query_id=query_id, total_latency_ms=_elapsed_ms(pipeline_start))
            return

        async for event in self._run_stage(PipelineStage.GENERATE):
            yield event
        try:
            stage_start = time.perf_counter()
            async for token in self._llm.stream_completion(SYSTEM_PROMPT, user_prompt):
                yield PipelineTokenEvent(token=token)
        except Exception as exc:  # noqa: BLE001
            logger.exception("pipeline.generate_failed", query_id=query_id)
            yield PipelineErrorEvent(stage=PipelineStage.GENERATE, message=str(exc))
            return
        yield PipelineStageEvent(
            stage=PipelineStage.GENERATE, status=StageStatus.SUCCESS, latency_ms=_elapsed_ms(stage_start)
        )

        yield PipelineDoneEvent(query_id=query_id, total_latency_ms=_elapsed_ms(pipeline_start))

    @staticmethod
    async def _run_stage(stage: PipelineStage) -> AsyncIterator[AnyPipelineEvent]:
        yield PipelineStageEvent(stage=stage, status=StageStatus.ACTIVE)
