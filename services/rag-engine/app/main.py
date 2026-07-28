"""FastAPI entrypoint for the RAG Workbench AI microservice.

Owns chunking, embeddings, vector search orchestration, and LLM streaming
(blueprint section 2). CORS is locked to the deployed frontend origin via
`CORS_ORIGINS` (section 13); every request is logged as structured JSON
correlated by `request_id`/`query_id` (section 14).
"""
from __future__ import annotations

import time
import uuid
from contextlib import asynccontextmanager

import structlog
from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.auth import AuthenticatedUser, get_current_user
from app.config import get_settings
from app.context import assemble_context
from app.embeddings import get_embedding_provider
from app.events import to_sse
from app.ingestion import SUPPORTED_SOURCE_TYPES, DocumentIngestor, IngestRequest
from app.logging_config import configure_logging, get_logger
from app.orchestrator import PipelineOrchestrator
from app.retrieval import DEFAULT_TOP_K, get_retriever

configure_logging()
logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    logger.info("rag_engine.startup", environment=settings.environment)
    yield
    logger.info("rag_engine.shutdown")


app = FastAPI(
    title="RAG Workbench - AI Engine",
    description="Chunking, embeddings, vector retrieval, and LLM orchestration for the RAG Workbench.",
    version="0.1.0",
    lifespan=lifespan,
)

_settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=_settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def request_context_middleware(request: Request, call_next):
    """Binds a request_id to every log line emitted while handling this request."""
    request_id = request.headers.get("x-request-id", str(uuid.uuid4()))
    structlog.contextvars.clear_contextvars()
    structlog.contextvars.bind_contextvars(request_id=request_id)

    start = time.perf_counter()
    response = await call_next(request)
    duration_ms = int((time.perf_counter() - start) * 1000)

    logger.info(
        "http.request",
        method=request.method,
        path=request.url.path,
        status_code=response.status_code,
        duration_ms=duration_ms,
    )
    response.headers["x-request-id"] = request_id
    return response


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str


@app.get("/health", response_model=HealthResponse, tags=["system"])
async def health() -> HealthResponse:
    return HealthResponse(status="ok", service="rag-engine", version=app.version)


class IngestRequestBody(BaseModel):
    document_id: str = Field(min_length=1)
    source_type: str = Field(min_length=1)
    file_url: str = Field(min_length=1)


class IngestResponse(BaseModel):
    document_id: str
    status: str


@app.post("/api/ingest", response_model=IngestResponse, status_code=202, tags=["ingestion"])
async def ingest_document(
    payload: IngestRequestBody,
    background_tasks: BackgroundTasks,
    user: AuthenticatedUser = Depends(get_current_user),
) -> IngestResponse:
    """Acknowledges an ingestion request and schedules chunk+embed as a background task.

    No queue is used at MVP scope (blueprint §10): the caller (the Next.js
    BFF) gets a fast ack here, and `DocumentIngestor.ingest` runs the heavy
    work -- download, text extraction, chunking, embedding, and the
    `document_chunks` writes -- after this request returns, updating the
    document's `status` to `ready`/`failed` when it finishes.
    """
    if payload.source_type not in SUPPORTED_SOURCE_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"source_type must be one of {SUPPORTED_SOURCE_TYPES}",
        )

    ingestor = DocumentIngestor()
    background_tasks.add_task(
        ingestor.ingest,
        IngestRequest(
            document_id=payload.document_id,
            user_id=user.user_id,
            source_type=payload.source_type,
            file_url=payload.file_url,
        ),
    )
    logger.info("ingest.scheduled", document_id=payload.document_id, user_id=user.user_id)
    return IngestResponse(document_id=payload.document_id, status="processing")


class QueryRequest(BaseModel):
    prompt: str = Field(min_length=1)
    document_id: str | None = None


@app.post("/api/query", tags=["pipeline"])
async def run_query(
    payload: QueryRequest,
    user: AuthenticatedUser = Depends(get_current_user),
) -> StreamingResponse:
    """Opens an SSE stream for a single RAG query.

    Runs embed -> retrieve -> assemble_context -> generate, relaying each
    stage/token/done/error event to the caller (typically the Next.js BFF,
    which relays it on to the browser) as it happens.
    """
    if not payload.prompt.strip():
        raise HTTPException(status_code=400, detail="prompt must not be empty")

    query_id = str(uuid.uuid4())
    orchestrator = PipelineOrchestrator()
    logger.info("query.started", query_id=query_id, user_id=user.user_id)

    async def event_stream():
        async for event in orchestrator.run(
            prompt=payload.prompt,
            user_id=user.user_id,
            query_id=query_id,
            document_id=payload.document_id,
        ):
            yield to_sse(event)

    return StreamingResponse(event_stream(), media_type="text/event-stream")


class RetrieveRequestBody(BaseModel):
    prompt: str = Field(min_length=1)
    document_id: str | None = None
    top_k: int | None = Field(default=None, gt=0, le=20)


class RetrievedChunkBody(BaseModel):
    chunk_id: str
    document_id: str
    document_title: str | None = None
    chunk_index: int
    content: str
    score: float


class RetrieveResponse(BaseModel):
    chunks: list[RetrievedChunkBody]
    context: str
    low_confidence: bool
    latency_ms: int


@app.post("/api/retrieve", response_model=RetrieveResponse, tags=["pipeline"])
async def retrieve_chunks(
    payload: RetrieveRequestBody,
    user: AuthenticatedUser = Depends(get_current_user),
) -> RetrieveResponse:
    """Runs embed -> retrieve -> assemble_context in isolation, no LLM call.

    Lets the caller inspect retrieval quality (scores, ownership scoping,
    confidence) on its own before the full SSE generation pipeline
    (`POST /api/query`) is exercised -- same ownership scoping and
    confidence threshold apply to both.
    """
    if not payload.prompt.strip():
        raise HTTPException(status_code=400, detail="prompt must not be empty")

    settings = get_settings()
    embedder = get_embedding_provider()
    retriever = get_retriever()
    top_k = payload.top_k or DEFAULT_TOP_K

    start = time.perf_counter()
    try:
        query_embedding = await embedder.embed_one(payload.prompt)
        chunks = await retriever.top_k(
            query_embedding, user_id=user.user_id, k=top_k, document_id=payload.document_id
        )
    except Exception as exc:  # noqa: BLE001 - surfaced as a typed HTTP error, not a 500 crash
        logger.exception("retrieve.failed", user_id=user.user_id)
        raise HTTPException(status_code=502, detail=f"Retrieval failed: {exc}") from exc

    context_result = assemble_context(chunks, settings.retrieval_min_score, settings.max_context_tokens)
    latency_ms = int((time.perf_counter() - start) * 1000)

    logger.info(
        "retrieve.completed",
        user_id=user.user_id,
        chunk_count=len(chunks),
        low_confidence=context_result.low_confidence,
        latency_ms=latency_ms,
    )
    return RetrieveResponse(
        chunks=[
            RetrievedChunkBody(
                chunk_id=chunk.chunk_id,
                document_id=chunk.document_id,
                document_title=chunk.document_title,
                chunk_index=chunk.chunk_index,
                content=chunk.content,
                score=chunk.score,
            )
            for chunk in chunks
        ],
        context=context_result.context,
        low_confidence=context_result.low_confidence,
        latency_ms=latency_ms,
    )
