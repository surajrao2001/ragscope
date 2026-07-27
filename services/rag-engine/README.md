# rag-engine

FastAPI AI microservice for the RAG Workbench: chunking, embeddings, pgvector
retrieval, and LLM orchestration with SSE pipeline events. See
`RAG_Workbench_Blueprint.md` (repo root) for the full architecture.

## Modules

| File | Responsibility |
|---|---|
| `app/main.py` | FastAPI app, CORS, request logging, `GET /health`, `POST /api/query` |
| `app/events.py` | Typed SSE event schema (`pipeline.stage`/`token`/`done`/`error`) |
| `app/chunking.py` | Fixed-size text chunker with overlap |
| `app/embeddings.py` | `EmbeddingProvider` interface + Gemini / OpenAI / mock |
| `app/retrieval.py` | `Retriever` interface + pgvector cosine top-k search |
| `app/orchestrator.py` | `LLMProvider` interface + Gemini / OpenAI / fake streaming + pipeline orchestration |
| `app/auth.py` | Supabase JWT verification dependency (HS256, `SUPABASE_JWT_SECRET`) |
| `app/config.py` | Environment-driven settings (`pydantic-settings`) |
| `app/logging_config.py` | Structured logging (`structlog`) |

## Providers

Priority for both embeddings and chat: **Gemini → OpenAI → mock/fake**.

| Env var | Role |
|---|---|
| `GEMINI_API_KEY` | Preferred. Embeddings via `gemini-embedding-001` (1536 dims, matches pgvector) + streaming chat via `gemini-3.5-flash` |
| `GEMINI_EMBEDDING_MODEL` | Optional override (default `gemini-embedding-001`) |
| `GEMINI_LLM_MODEL` | Optional override (default `gemini-3.5-flash`) |
| `OPENAI_API_KEY` | Fallback when Gemini is unset (`text-embedding-3-small` + `gpt-4o-mini`) |

Vectors stay at **1536 dimensions** (`output_dimensionality=1536` on Gemini); no schema migration is required. If you previously ingested with a different embedding model/space, re-upload documents so chunks are re-embedded.

## Run locally

```bash
cd services/rag-engine
python -m venv .venv
# Windows
.venv\Scripts\activate
# macOS/Linux
source .venv/bin/activate

pip install -r requirements-dev.txt
cp .env.example .env

uvicorn app.main:app --reload --port 8000
```

Visit `http://localhost:8000/health` to confirm it's running, or
`http://localhost:8000/docs` for the interactive OpenAPI docs.

`GEMINI_API_KEY` / `OPENAI_API_KEY` and `DATABASE_URL` are optional for local
dev: leaving the API keys unset automatically falls back to a deterministic
`MockEmbeddingProvider`, a canned-token `FakeLLMProvider`, and (without
`DATABASE_URL`) an in-memory `FakeRetriever`, so the `/api/query` pipeline is
fully runnable without any external credentials.
`SUPABASE_JWT_SECRET` is required to call `/api/query` (or any endpoint
behind `get_current_user`).

## Run tests

```bash
pip install -r requirements-dev.txt
pytest --cov
```

## Lint

```bash
ruff check .
```

## Docker

```bash
docker build -t rag-engine .
docker run --env-file .env -p 8000:8000 rag-engine
```

The `Dockerfile` reads `$PORT` at runtime (defaulting to `8000`), matching
how Render injects the port for web services.
