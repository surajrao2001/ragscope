from __future__ import annotations

import pytest

from app.chunking import chunk_text, estimate_token_count


def test_empty_text_produces_no_chunks() -> None:
    assert chunk_text("") == []
    assert chunk_text("   \n\t  ") == []


def test_short_text_produces_a_single_chunk() -> None:
    text = "The quick brown fox jumps over the lazy dog."

    chunks = chunk_text(text, chunk_size=1000, chunk_overlap=100)

    assert len(chunks) == 1
    assert chunks[0].index == 0
    assert chunks[0].content == text
    assert chunks[0].start_char == 0
    assert chunks[0].end_char == len(text)


def test_long_text_is_split_into_multiple_chunks() -> None:
    text = " ".join(f"word{i}" for i in range(500))

    chunks = chunk_text(text, chunk_size=100, chunk_overlap=20)

    assert len(chunks) > 1
    for chunk in chunks:
        assert len(chunk.content) <= 100
    # Indices are contiguous starting at 0.
    assert [chunk.index for chunk in chunks] == list(range(len(chunks)))


def test_chunks_overlap_by_reincluding_trailing_content() -> None:
    text = " ".join(f"word{i}" for i in range(200))

    chunks = chunk_text(text, chunk_size=80, chunk_overlap=20)

    assert len(chunks) > 1
    first_tail = chunks[0].content[-10:]
    assert first_tail in chunks[1].content or chunks[0].content.split()[-1] in chunks[1].content


def test_chunk_boundaries_snap_to_whitespace_not_mid_word() -> None:
    text = " ".join(f"word{i}" for i in range(200))

    chunks = chunk_text(text, chunk_size=50, chunk_overlap=10)

    for chunk in chunks:
        for token in chunk.content.split():
            assert token.startswith("word")


def test_token_count_is_populated_and_positive() -> None:
    chunks = chunk_text("hello world, this is a reasonably long sentence to chunk.")

    assert all(chunk.token_count > 0 for chunk in chunks)
    assert chunks[0].token_count == estimate_token_count(chunks[0].content)


@pytest.mark.parametrize(
    ("chunk_size", "chunk_overlap"),
    [(0, 0), (-10, 0), (100, -1), (100, 100), (100, 150)],
)
def test_invalid_configuration_raises(chunk_size: int, chunk_overlap: int) -> None:
    with pytest.raises(ValueError):
        chunk_text("some text", chunk_size=chunk_size, chunk_overlap=chunk_overlap)


def test_full_text_is_covered_without_gaps() -> None:
    text = " ".join(f"word{i}" for i in range(300))

    chunks = chunk_text(text, chunk_size=120, chunk_overlap=30)

    # Every chunk's start should be <= the previous chunk's end so no
    # content is silently skipped between chunks.
    for previous, current in zip(chunks, chunks[1:], strict=False):
        assert current.start_char <= previous.end_char
