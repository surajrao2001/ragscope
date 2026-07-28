from __future__ import annotations

from unittest.mock import patch

import pytest

from app.chunking import Chunk
from app.embeddings import MockEmbeddingProvider
from app.ingestion import (
    DocumentIngestor,
    IngestionError,
    IngestRequest,
    extract_text,
)


class FakeRepository:
    """In-memory `DocumentRepository` stand-in that records every call."""

    def __init__(self) -> None:
        self.inserted_chunks: list[Chunk] = []
        self.inserted_embeddings: list[list[float]] = []
        self.statuses: list[str] = []

    async def insert_chunks(self, document_id: str, chunks: list[Chunk], embeddings) -> None:
        assert len(chunks) == len(embeddings)
        self.document_id = document_id
        self.inserted_chunks = chunks
        self.inserted_embeddings = list(embeddings)

    async def set_status(self, document_id: str, status: str) -> None:
        self.document_id = document_id
        self.statuses.append(status)


def _make_downloader(payload: bytes):
    async def downloader(file_url: str) -> bytes:
        assert file_url == "https://example.com/signed/file"
        return payload

    return downloader


def test_extract_text_decodes_txt_and_md() -> None:
    assert extract_text(b"hello world", "txt") == "hello world"
    assert extract_text(b"# heading\ntext", "md") == "# heading\ntext"


def test_extract_text_rejects_unsupported_source_type() -> None:
    with pytest.raises(IngestionError):
        extract_text(b"whatever", "url")


def test_extract_pdf_text_joins_page_text() -> None:
    class FakePage:
        def __init__(self, text: str) -> None:
            self._text = text

        def extract_text(self) -> str:
            return self._text

    class FakeReader:
        def __init__(self, _stream) -> None:
            self.pages = [FakePage("Page one."), FakePage("Page two.")]

    with patch("app.ingestion.PdfReader", FakeReader):
        text = extract_text(b"%PDF-fake-bytes", "pdf")

    assert text == "Page one.\n\nPage two."


@pytest.mark.asyncio
async def test_ingest_happy_path_chunks_embeds_and_marks_ready() -> None:
    text = " ".join(f"word{i}" for i in range(400))
    repository = FakeRepository()
    ingestor = DocumentIngestor(
        embedder=MockEmbeddingProvider(),
        repository=repository,
        downloader=_make_downloader(text.encode("utf-8")),
    )

    await ingestor.ingest(
        IngestRequest(
            document_id="doc-1",
            user_id="user-1",
            source_type="txt",
            file_url="https://example.com/signed/file",
        )
    )

    assert repository.statuses == ["ready"]
    assert len(repository.inserted_chunks) > 0
    assert len(repository.inserted_embeddings) == len(repository.inserted_chunks)
    assert all(len(embedding) == 1536 for embedding in repository.inserted_embeddings)


@pytest.mark.asyncio
async def test_ingest_marks_failed_when_download_raises() -> None:
    repository = FakeRepository()

    async def exploding_downloader(_file_url: str) -> bytes:
        raise RuntimeError("network unreachable")

    ingestor = DocumentIngestor(
        embedder=MockEmbeddingProvider(),
        repository=repository,
        downloader=exploding_downloader,
    )

    await ingestor.ingest(
        IngestRequest(
            document_id="doc-2",
            user_id="user-1",
            source_type="txt",
            file_url="https://example.com/signed/file",
        )
    )

    assert repository.statuses == ["failed"]
    assert repository.inserted_chunks == []


@pytest.mark.asyncio
async def test_ingest_marks_failed_when_document_has_no_extractable_text() -> None:
    repository = FakeRepository()
    ingestor = DocumentIngestor(
        embedder=MockEmbeddingProvider(),
        repository=repository,
        downloader=_make_downloader(b"   \n\t  "),
    )

    await ingestor.ingest(
        IngestRequest(
            document_id="doc-3",
            user_id="user-1",
            source_type="txt",
            file_url="https://example.com/signed/file",
        )
    )

    assert repository.statuses == ["failed"]


@pytest.mark.asyncio
async def test_ingest_marks_failed_when_chunk_limit_exceeded() -> None:
    repository = FakeRepository()
    ingestor = DocumentIngestor(
        embedder=MockEmbeddingProvider(),
        repository=repository,
        downloader=_make_downloader(b"word " * 50),
    )

    with patch("app.ingestion.MAX_CHUNKS_PER_DOCUMENT", 0):
        await ingestor.ingest(
            IngestRequest(
                document_id="doc-4",
                user_id="user-1",
                source_type="txt",
                file_url="https://example.com/signed/file",
            )
        )

    assert repository.statuses == ["failed"]


@pytest.mark.asyncio
async def test_ingest_is_a_noop_without_a_repository() -> None:
    """When `DATABASE_URL` isn't configured there's nowhere to persist status,
    so ingestion should log and return rather than raising."""
    ingestor = DocumentIngestor(
        embedder=MockEmbeddingProvider(),
        repository=None,
        downloader=_make_downloader(b"hello world"),
    )

    await ingestor.ingest(
        IngestRequest(
            document_id="doc-5",
            user_id="user-1",
            source_type="txt",
            file_url="https://example.com/signed/file",
        )
    )


class _FailingEmbedder:
    async def embed(self, texts: list[str]) -> list[list[float]]:
        raise RuntimeError("embedding provider unavailable")

    async def embed_one(self, text: str) -> list[float]:
        raise RuntimeError("embedding provider unavailable")


@pytest.mark.asyncio
async def test_ingest_marks_failed_when_embedder_raises() -> None:
    repository = FakeRepository()
    ingestor = DocumentIngestor(
        embedder=_FailingEmbedder(),
        repository=repository,
        downloader=_make_downloader(b"hello world"),
    )

    await ingestor.ingest(
        IngestRequest(
            document_id="doc-6",
            user_id="user-1",
            source_type="txt",
            file_url="https://example.com/signed/file",
        )
    )

    assert repository.statuses == ["failed"]
    assert repository.inserted_chunks == []
