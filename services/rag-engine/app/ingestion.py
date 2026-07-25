"""Document ingestion: text extraction -> chunking -> embedding -> writes to `document_chunks`.

Runs as a FastAPI `BackgroundTasks` job kicked off by `POST /api/ingest`
(blueprint §10 -- no queue at MVP scope; ingestion volume is small enough
to process synchronously in-process after the caller gets a fast ack).
Every failure updates the document's `status` to `failed` so the UI shows
a clear state instead of an indefinite "processing" spinner (blueprint
§21).
"""
from __future__ import annotations

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from io import BytesIO

from pypdf import PdfReader

from app.chunking import Chunk, chunk_text
from app.config import get_settings
from app.embeddings import EmbeddingProvider, get_embedding_provider
from app.http import create_async_client
from app.logging_config import get_logger
from app.pgvector import to_pgvector_literal

logger = get_logger(__name__)

SUPPORTED_SOURCE_TYPES = ("pdf", "txt", "md")

# Guards against a pathological document exhausting the embedding budget
# (and this process's memory) on a single ingest request.
MAX_CHUNKS_PER_DOCUMENT = 2000

Downloader = Callable[[str], Awaitable[bytes]]


class IngestionError(Exception):
    """Raised when a document can't be ingested; the caller marks it `failed`."""


@dataclass(frozen=True)
class IngestRequest:
    document_id: str
    user_id: str
    source_type: str
    file_url: str


async def download_file(file_url: str) -> bytes:
    async with create_async_client(timeout=30.0, follow_redirects=True) as client:
        response = await client.get(file_url)
        response.raise_for_status()
        return response.content


def extract_text(raw: bytes, source_type: str) -> str:
    if source_type in ("txt", "md"):
        return raw.decode("utf-8", errors="replace")
    if source_type == "pdf":
        return _extract_pdf_text(raw)
    raise IngestionError(f"Unsupported source_type for ingestion: {source_type!r}")


def _extract_pdf_text(raw: bytes) -> str:
    """Extract text from a text-based PDF (MVP scope -- no OCR for scanned/image PDFs)."""
    reader = PdfReader(BytesIO(raw))
    pages = [page.extract_text() or "" for page in reader.pages]
    return "\n\n".join(pages)


class DocumentRepository:
    """Direct Postgres writer for `documents` / `document_chunks`.

    The write-side counterpart to `retrieval.py`'s read-only pgvector
    access -- both talk to the same Supabase Postgres instance via
    `DATABASE_URL`, bypassing the Supabase SDK/RLS entirely since the
    rag-engine is a trusted backend service, not a browser client.
    """

    def __init__(self, database_url: str) -> None:
        self._database_url = database_url
        self._pool = None

    async def _get_pool(self):
        if self._pool is None:
            import asyncpg

            self._pool = await asyncpg.create_pool(self._database_url)
        return self._pool

    async def insert_chunks(
        self, document_id: str, chunks: list[Chunk], embeddings: list[list[float]]
    ) -> None:
        pool = await self._get_pool()
        rows = [
            (
                document_id,
                chunk.index,
                chunk.content,
                chunk.token_count,
                to_pgvector_literal(embedding),
            )
            for chunk, embedding in zip(chunks, embeddings, strict=True)
        ]
        async with pool.acquire() as connection:
            await connection.executemany(
                """
                INSERT INTO document_chunks (document_id, chunk_index, content, token_count, embedding)
                VALUES ($1, $2, $3, $4, $5::vector)
                """,
                rows,
            )

    async def set_status(self, document_id: str, status: str) -> None:
        pool = await self._get_pool()
        async with pool.acquire() as connection:
            await connection.execute(
                "UPDATE documents SET status = $1 WHERE id = $2", status, document_id
            )

    async def close(self) -> None:
        if self._pool is not None:
            await self._pool.close()
            self._pool = None


class DocumentIngestor:
    """Orchestrates a single document's ingest: download -> extract -> chunk -> embed -> write.

    Dependencies are injectable (mirroring `PipelineOrchestrator`'s style)
    so the pipeline can be exercised in tests with fakes, without any
    network access or a live database.
    """

    def __init__(
        self,
        embedder: EmbeddingProvider | None = None,
        repository: DocumentRepository | None = None,
        downloader: Downloader | None = None,
    ) -> None:
        settings = get_settings()
        self._embedder = embedder or get_embedding_provider()
        self._repository = repository or (
            DocumentRepository(settings.database_url) if settings.database_url else None
        )
        self._downloader = downloader or download_file

    async def ingest(self, request: IngestRequest) -> None:
        if self._repository is None:
            logger.error(
                "ingestion.no_database_url_cannot_persist_status", document_id=request.document_id
            )
            return

        try:
            raw = await self._downloader(request.file_url)
            text = extract_text(raw, request.source_type)
            chunks = chunk_text(text)

            if not chunks:
                raise IngestionError("Document contains no extractable text")
            if len(chunks) > MAX_CHUNKS_PER_DOCUMENT:
                raise IngestionError(f"Document exceeds the {MAX_CHUNKS_PER_DOCUMENT}-chunk ingest limit")

            embeddings = await self._embedder.embed([chunk.content for chunk in chunks])
            await self._repository.insert_chunks(request.document_id, chunks, embeddings)
            await self._repository.set_status(request.document_id, "ready")
            logger.info(
                "ingestion.completed", document_id=request.document_id, chunk_count=len(chunks)
            )
        except Exception:  # noqa: BLE001 - any failure must still mark the document failed
            logger.exception("ingestion.failed", document_id=request.document_id)
            await self._repository.set_status(request.document_id, "failed")
