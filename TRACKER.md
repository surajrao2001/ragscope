# RAGScope Implementation Tracker

Base branch: `develop` · Blueprint: `RAG_Workbench_Blueprint.md` · No `my-ui-library`

## Done
- [x] `feature/shared-infra` — shared-types, migration, docker-compose, env
- [x] `feature/fastapi-scaffold` — rag-engine modules, SSE schema, tests
- [x] `feature/nextjs-scaffold` — App Router, local UI kit, demo workbench
- [x] Merged to `main` → `develop` cut as integration line
- [x] `feature/supabase-auth` — Supabase Auth + middleware + protected routes + login/callback
- [x] `feature/document-ingestion` — upload → Storage → FastAPI chunk/embed → `document_chunks`
- [x] `feature/vector-retrieval` — pgvector cosine top-k + context assembly + confidence threshold
- [x] `feature/sse-streaming` — Next BFF SSE relay + browser client into pipelineStore

### Plan (`feature/sse-streaming`)
1. [x] Implement `POST /api/query` — auth, validate body `{ prompt, document_id? }`, create `queries` row if practical, forward JWT to FastAPI `POST /api/query`, stream SSE frames through (`text/event-stream`)
2. [x] Client SSE consumer (fetch + ReadableStream; EventSource can't POST) — parse `pipeline.stage|token|done|error`, dispatch into `pipelineStore`
3. [x] Wire workbench page: real "Run query" instead of / alongside demo; pass document_id when available
4. [x] Persist pipeline events to `query_pipeline_events` when feasible (or document deferral if too large for this branch) — deferred: only the `queries` row is persisted (best-effort, fire-and-forget) this branch; `query_pipeline_events` persistence and aligning the row's id with FastAPI's internally-generated `query_id` are left for a follow-up since FastAPI's `POST /api/query` doesn't accept a client-supplied id today
5. [x] Reconnect/backoff notes for relay errors (blueprint §21) — relay/client surface typed `{ error: { code, message } }` and terminal `pipeline.error` states today; automatic reconnect-with-backoff on a dropped connection is noted as a follow-up, not implemented this branch
6. [x] Tests for SSE parse helper + query route auth/relay shape; update TRACKER
7. [x] Commit only on `feature/sse-streaming`

## Up next
- [ ] `feature/pipeline-canvas` (wire live events; UI shell exists)
- [ ] `feature/context-inspector` (wire live payloads; UI shell exists)
- [ ] `feature/rate-limiting`
- [ ] `feature/ci-cd`
- [ ] `feature/tests`
- [ ] `feature/deployment`
