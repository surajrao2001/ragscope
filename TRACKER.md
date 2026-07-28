# RAGScope Implementation Tracker

Base branch: `develop` · Blueprint: `RAG_Workbench_Blueprint.md` · No `my-ui-library`

## Done
- [x] `feature/shared-infra`
- [x] `feature/fastapi-scaffold`
- [x] `feature/nextjs-scaffold`
- [x] Merged to `main` → `develop` cut as integration line
- [x] `feature/supabase-auth`
- [x] `feature/document-ingestion`
- [x] `feature/vector-retrieval`
- [x] `feature/sse-streaming`
- [x] `feature/pipeline-canvas`
- [x] `feature/gemini-provider` — Gemini default for embeddings (`gemini-embedding-001` @ 1536) + streaming LLM (`gemini-3.5-flash`); OpenAI optional fallback; mock/fake when neither key is set
- [x] `feature/context-inspector` — live Monaco JSON/chunks/prompt from pipeline store + assemble_context SSE payload (no mock fallback)
- [x] `feature/rate-limiting` — Upstash sliding-window on POST `/api/query` (20/min) + POST `/api/documents` (30/min); fail-open when REST env unset
- [x] `feature/ci-cd` — GitHub Actions `ci.yml` (web + rag-engine) and `deploy.yml` (Vercel/Render hooks after CI on `main`)
- [x] `feature/tests` — Vitest + RTL web coverage gaps (auth/API/SSE stream/Markdown) + rag-engine JWKS/retrieval/ingest edges; `@vitest/coverage-v8` in CI (`npm test -- --coverage`); pytest-cov already wired
- [x] `feature/deployment` — deployment docs completed for Vercel (`apps/web`) and Render (`services/rag-engine`), including Supabase auth callback + transaction pooler guidance

## Up next
- [ ] No tracked items remaining
