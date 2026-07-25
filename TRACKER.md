# RAGScope Implementation Tracker

Base branch: `develop` · Blueprint: `RAG_Workbench_Blueprint.md` · No `my-ui-library`

## Done
- [x] `feature/shared-infra` — shared-types, migration, docker-compose, env
- [x] `feature/fastapi-scaffold` — rag-engine modules, SSE schema, tests
- [x] `feature/nextjs-scaffold` — App Router, local UI kit, demo workbench
- [x] Merged to `main` → `develop` cut as integration line
- [x] `feature/supabase-auth` — Supabase Auth + middleware + protected routes + login/callback
- [x] `feature/document-ingestion` — upload → Storage → FastAPI chunk/embed → `document_chunks`

### Done (`feature/document-ingestion`)
1. [x] Supabase Storage `documents` bucket + RLS policies (`infra/supabase/migrations/002_document_storage.sql`)
2. [x] Next.js `GET/POST /api/documents`, `DELETE /api/documents/[id]` — auth, validate type/size, store file, insert `documents` row (`processing`), trigger FastAPI ingest
3. [x] FastAPI `POST /api/ingest` — download signed URL, extract text (txt/md + PDF via `pypdf`), chunk, embed, write `document_chunks`, set status `ready`/`failed` (`BackgroundTasks`, no queue per blueprint §10)
4. [x] Documents UI wired to real API via TanStack Query — upload control, status badges, delete action, polling while `processing`
5. [x] PDF/txt/md allow-list; 10MB size limit; typed `{ error: { code, message } }`
6. [x] Tests: `validateUpload.test.ts` (Vitest), `test_ingestion.py` + `test_ingest_endpoint.py` (pytest) — 33 pytest + 31 web tests passing
7. [x] Fixed a pre-existing Next.js 15 async `cookies()`/route `params` incompatibility in `lib/supabase/server.ts` and the auth routes (blocked `npm run typecheck` and broke session auth at runtime for every route, including the new document routes)
8. [x] Non-blocking ingestion + live status (async/realtime enhancement): root cause of the "slow upload" feel was `POST /api/documents` *awaiting* the Next→FastAPI `/api/ingest` network round trip (DNS/TLS + a possible cold start on a spun-down free instance) before responding — chunk/embed itself was already off the request path via `BackgroundTasks`. Fixed by scheduling the FastAPI hand-off with Next.js 15's `after()` (`app/api/documents/route.ts`) so `201` returns right after the Storage write + `documents` insert, while `after()` still guarantees the ingest request is sent (no serverless after-response drop). Replaced the fixed 3s poll with a Supabase Realtime `postgres_changes` subscription on `documents` (`lib/documents/useDocumentsRealtime.ts` + pure reducer `lib/documents/realtime.ts`), RLS-scoped to the owner automatically; polling now only runs as a fallback when the Realtime channel isn't `connected` (`app/(dashboard)/documents/page.tsx`). New migration `infra/supabase/migrations/003_realtime_documents.sql` adds `documents` to the `supabase_realtime` publication — **requires Realtime enabled for the project** (Database → Replication in the Supabase dashboard, or run the migration). Ingestion stays in-process (`BackgroundTasks`, no queue) per blueprint §10.

## Up next
- [ ] `feature/vector-retrieval`
- [ ] `feature/sse-streaming`
- [ ] `feature/pipeline-canvas` (wire live events; UI shell exists)
- [ ] `feature/context-inspector` (wire live payloads; UI shell exists)
- [ ] `feature/rate-limiting`
- [ ] `feature/ci-cd`
- [ ] `feature/tests`
- [ ] `feature/deployment`
