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

### Plan (`feature/vector-retrieval`)
1. [x] Harden `PgVectorRetriever` — join `documents` for ownership (`user_id`) + `status = 'ready'` + optional `document_id` filter; return scores + optional `document_title`
2. [x] Extract/improve context assembly (`app/context.py` — citations, token budget guardrails per blueprint §12)
3. [x] Retrieval confidence threshold (`RETRIEVAL_MIN_SCORE`) — low similarity → distinct low-confidence path for orchestrator/SSE (skips the LLM call, blueprint §21)
4. [x] Dedicated `POST /api/retrieve` (auth required) for inspectable retrieval without full generation (useful before SSE branch)
5. [x] Tests for SQL scoping, top-k ordering, assembly, confidence filtering
6. [x] Update tracker; commit only on this branch

## Up next
- [ ] `feature/sse-streaming`
- [ ] `feature/pipeline-canvas` (wire live events; UI shell exists)
- [ ] `feature/context-inspector` (wire live payloads; UI shell exists)
- [ ] `feature/rate-limiting`
- [ ] `feature/ci-cd`
- [ ] `feature/tests`
- [ ] `feature/deployment`
