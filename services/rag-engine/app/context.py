"""Context assembly: turn retrieved chunks into a citation-preserving prompt.

Blueprint section 12: context assembly keeps chunk boundaries and source IDs
intact so a citation in the generated answer can be mapped back to a specific
chunk node in the canvas; a max-context-token budget is enforced before the
LLM call, dropping the lowest-scored chunks first when over budget; and
confidence (based on the retrieval cosine-similarity score) is evaluated
explicitly here rather than being smuggled into a generic failure path
(section 21).
"""
from __future__ import annotations

from dataclasses import dataclass

from app.retrieval import RetrievedChunk

# Same cheap heuristic as chunking.py -- no tokenizer download needed to
# estimate a prompt budget.
CHARS_PER_TOKEN_ESTIMATE = 4


def estimate_tokens(text: str) -> int:
    return max(1, len(text) // CHARS_PER_TOKEN_ESTIMATE) if text else 0


def _estimate_tokens(text: str) -> int:
    return estimate_tokens(text)


def _chunk_label(chunk: RetrievedChunk) -> str:
    source = chunk.document_title or chunk.document_id
    return f"[chunk {chunk.chunk_index} | {source}]"


@dataclass(frozen=True)
class ContextResult:
    """Result of assembling a prompt context from retrieved chunks."""

    context: str
    used_chunks: list[RetrievedChunk]
    low_confidence: bool


def filter_by_confidence(chunks: list[RetrievedChunk], min_score: float) -> list[RetrievedChunk]:
    """Keep only chunks whose similarity score clears `min_score`."""
    return [chunk for chunk in chunks if chunk.score >= min_score]


def enforce_token_budget(chunks: list[RetrievedChunk], max_tokens: int) -> list[RetrievedChunk]:
    """Trim `chunks` to fit within `max_tokens`, dropping lowest-scored ones first.

    Preserves the original relative order of the chunks that survive (the
    caller's relevance ranking), only removing items from the tail of a
    by-score-ascending pass until the running total fits the budget.
    """
    total = sum(_estimate_tokens(chunk.content) for chunk in chunks)
    if total <= max_tokens:
        return list(chunks)

    dropped_ids: set[str] = set()
    for chunk in sorted(chunks, key=lambda c: c.score):
        if total <= max_tokens:
            break
        dropped_ids.add(chunk.chunk_id)
        total -= _estimate_tokens(chunk.content)

    return [chunk for chunk in chunks if chunk.chunk_id not in dropped_ids]


def assemble_context(
    chunks: list[RetrievedChunk],
    min_score: float,
    max_context_tokens: int,
) -> ContextResult:
    """Filter by confidence, enforce the token budget, and render citations.

    Returns `low_confidence=True` when no retrieved chunk clears `min_score`
    -- callers should treat this as a distinct state (blueprint section 21):
    skip the LLM call and surface a clear "not enough context" signal rather
    than letting a near-empty/irrelevant context flow into generation.
    """
    confident_chunks = filter_by_confidence(chunks, min_score)
    if not confident_chunks:
        return ContextResult(context="", used_chunks=[], low_confidence=True)

    used_chunks = enforce_token_budget(confident_chunks, max_context_tokens)
    context = "\n\n".join(f"{_chunk_label(chunk)} {chunk.content}" for chunk in used_chunks)
    return ContextResult(context=context, used_chunks=used_chunks, low_confidence=False)
