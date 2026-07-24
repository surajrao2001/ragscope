# RAGScope Implementation Tracker

Base branch: `develop` · Blueprint: `RAG_Workbench_Blueprint.md` · No `my-ui-library`

## Done
- [x] `feature/shared-infra` — shared-types, migration, docker-compose, env
- [x] `feature/fastapi-scaffold` — rag-engine modules, SSE schema, tests
- [x] `feature/nextjs-scaffold` — App Router, local UI kit, demo workbench
- [x] Merged to `main` → `develop` cut as integration line
- [x] `feature/supabase-auth` — Supabase Auth + middleware + protected routes + login/callback

### Plan (`feature/supabase-auth`) — completed
1. [x] Add `@supabase/ssr` + `@supabase/supabase-js`; env in `.env.example`
2. [x] `lib/supabase/` — browser client, server client, middleware helper
3. [x] Next.js middleware — verify session; protect `(dashboard)/*` (`/documents`, `/workbench/*`); redirect unauth → `/login?next=...`
4. [x] `GET /api/auth/callback` — OAuth/code exchange per blueprint §8–§9 (GET, not POST — browser is redirected here by the provider and can't carry a body); `/api/auth/sign-in`, `/api/auth/sign-up`, `/api/auth/sign-out` route handlers for the cookie-based session itself
5. [x] Login UI — email/password sign-in + sign-up toggle + GitHub OAuth button; session via httpOnly cookies (no raw tokens in browser JS)
6. [x] Dashboard layout/Topbar — sign-out control; `/api/documents`, `/api/query`, `/api/query/:id/trace` return 401 JSON without a session
7. [x] Vitest coverage for pure helpers (`isProtectedPath`, `buildLoginRedirectPath`, Supabase env resolution) instead of a flaky mocked-middleware test
8. [x] Committed on `feature/supabase-auth` only — Conventional Commits — `main`/`develop` untouched

## In progress
_(none — `feature/supabase-auth` ready for PR into `develop`)_

## Up next (off `develop` after auth merges)
- [ ] `feature/document-ingestion`
- [ ] `feature/vector-retrieval`
- [ ] `feature/sse-streaming`
- [ ] `feature/pipeline-canvas` (wire live events; UI shell exists)
- [ ] `feature/context-inspector` (wire live payloads; UI shell exists)
- [ ] `feature/rate-limiting`
- [ ] `feature/ci-cd`
- [ ] `feature/tests`
- [ ] `feature/deployment`
