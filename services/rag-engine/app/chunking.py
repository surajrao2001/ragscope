"""Fixed-size text chunker with configurable overlap.

Used at ingestion time to split a document's raw text into
`document_chunks` rows before embedding (blueprint section 10).
"""
from __future__ import annotations

from dataclasses import dataclass

DEFAULT_CHUNK_SIZE = 1000
DEFAULT_CHUNK_OVERLAP = 200

# Cheap, dependency-free heuristic (no tokenizer download required at
# ingestion time): English text averages roughly 4 characters per token.
_CHARS_PER_TOKEN_ESTIMATE = 4


@dataclass(frozen=True)
class Chunk:
    index: int
    content: str
    token_count: int
    start_char: int
    end_char: int


def estimate_token_count(text: str) -> int:
    """Approximate the token count of `text` without a real tokenizer."""
    return max(1, len(text) // _CHARS_PER_TOKEN_ESTIMATE)


def chunk_text(
    text: str,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    chunk_overlap: int = DEFAULT_CHUNK_OVERLAP,
) -> list[Chunk]:
    """Split `text` into overlapping, fixed-size chunks.

    - Chunk boundaries snap back to the nearest preceding whitespace (when
      one exists within the window) so words aren't split mid-token.
    - `chunk_overlap` characters from the tail of each chunk are re-included
      at the head of the next chunk, so retrieval doesn't lose context that
      straddles a chunk boundary.

    Raises:
        ValueError: if `chunk_size` is not positive, `chunk_overlap` is
            negative, or `chunk_overlap >= chunk_size` (which would prevent
            forward progress).
    """
    if chunk_size <= 0:
        raise ValueError("chunk_size must be positive")
    if chunk_overlap < 0:
        raise ValueError("chunk_overlap must be non-negative")
    if chunk_overlap >= chunk_size:
        raise ValueError("chunk_overlap must be smaller than chunk_size")

    normalized = text.strip()
    if not normalized:
        return []

    chunks: list[Chunk] = []
    text_len = len(normalized)
    start = 0
    index = 0

    while start < text_len:
        end = min(start + chunk_size, text_len)

        if end < text_len:
            boundary = normalized.rfind(" ", start, end)
            if boundary > start:
                end = boundary

        content = normalized[start:end].strip()
        if content:
            chunks.append(
                Chunk(
                    index=index,
                    content=content,
                    token_count=estimate_token_count(content),
                    start_char=start,
                    end_char=end,
                )
            )
            index += 1

        if end >= text_len:
            break

        # Guarantees forward progress even if `content` was empty (e.g. a
        # run of whitespace), preventing an infinite loop.
        next_start = max(end - chunk_overlap, start + 1)
        start = _snap_forward_to_word_boundary(normalized, next_start, end, text_len)

    return chunks


def _snap_forward_to_word_boundary(text: str, position: int, chunk_end: int, text_len: int) -> int:
    """If `position` lands mid-word, advance to the start of the next word.

    Character-based overlap can land inside a word; snapping forward keeps
    every chunk's content made up of whole words. Prefers a boundary inside
    the current chunk's overlap window `[position, chunk_end)`, falling back
    to the next whitespace anywhere later in the text.
    """
    if position >= text_len:
        return position
    if text[position].isspace() or text[position - 1].isspace():
        return position

    boundary = text.find(" ", position, chunk_end)
    if boundary == -1:
        boundary = text.find(" ", position)
    return boundary + 1 if boundary != -1 else position
