# RAG Workbench (RAGScope)

An interactive RAG (Retrieval-Augmented Generation) inspector: upload documents, run a query, and watch the entire pipeline — chunking, embedding, vector retrieval, context assembly, LLM generation — visualized live instead of hidden behind a spinner.

Full design rationale, diagrams, and trade-off discussion live in [`RAG_Workbench_Blueprint.md`](./RAG_Workbench_Blueprint.md). This README is the practical "how do I run this" companion to that document.

## Architecture summary

**Modular monolith (Next.js) + one dedicated AI microservice (FastAPI)** — not full microservices. RAG/embedding logic is Python-native territory (tokenizers, embedding libs), so it gets its own service; everything else (auth, document CRUD, the BFF API, UI) stays in one Next.js app. See blueprint section 1 for the full "why not microservices / why not pure monolith" comparison.

```
Browser --HTTPS--> Next.js (apps/web, Vercel)
                      |  auth check, rate-limit check (Upstash Redis)
                      v
                  FastAPI (services/rag-engine, Render)
                      |  chunk -> embed -> retrieve -> generate, SSE events
                      v
        Supabase Postgres + pgvector  <-- also used directly by Next.js for CRUD/RLS
                      |
                  Gemini API (embeddings + streaming; OpenAI optional fallback)
```

| Layer | Choice |
|---|---|
| Frontend + BFF | Next.js 14 (App Router), TypeScript, Tailwind, React Flow, TanStack Query, Zustand |
| AI microservice | Python 3.11 + FastAPI (chunking, embeddings, retrieval, orchestration, SSE emission) |
| Database + vector store | Supabase Postgres with `pgvector` (no separate vector DB) |
| Auth | Supabase Auth (JWT, verified independently by both Next.js and FastAPI) |
| Cache / rate limiting | Upstash Redis (HTTP-based, serverless-friendly) |
| LLM / embeddings | Gemini `gemini-3.5-flash` + `gemini-embedding-001` (1536 dims); OpenAI optional fallback; swappable `LLMProvider` / `EmbeddingProvider` |

The SSE contract that ties the AI microservice to the browser (`pipeline.stage`, `pipeline.token`, `pipeline.done`, `pipeline.error`) and every shared data shape (`Document`, `DocumentChunk`, `Query`, `QueryPipelineEvent`, the `{ error: { code, message } }` API error shape) are defined once, as zod schemas, in [`packages/shared-types`](./packages/shared-types).

### UI primitives are local, not from `my-ui-library`

The blueprint (section 24) originally scoped pulling generic primitives (`Button`, `Modal`, `Tabs`, `FormField`, `ThemeProvider`) from the author's published `@surajrao/my-ui-library` package. **That plan is not followed in this repo**: all UI primitives live locally under `apps/web` instead. This is a deliberate call to avoid taking on an external dependency-version and release-cadence risk for the workbench while its own UI is still taking shape — not an oversight. Revisit only once `my-ui-library` primitives are genuinely stable and a second real consumer need re-emerges.

## Monorepo layout

```
ragscope/
├── apps/web/                       # Next.js 14 App Router frontend + BFF
├── services/rag-engine/            # FastAPI AI microservice
├── packages/shared-types/          # @ragscope/shared-types — zod schemas + TS types
├── infra/
│   ├── docker-compose.yml          # local Redis only; Supabase runs via `supabase start`
│   └── supabase/migrations/        # SQL migrations applied to the Supabase Postgres instance
├── .github/
│   ├── PULL_REQUEST_TEMPLATE.md
│   └── workflows/                  # CI + deploy (see CI / CD below)
├── .env.example                    # every env var needed across web + rag-engine + supabase + upstash + Gemini/OpenAI
└── RAG_Workbench_Blueprint.md      # full architecture blueprint
```

## Prerequisites

- Node.js 20+ and npm
- Python 3.11+
- Docker (for local Redis and for the Supabase CLI's local stack)
- [Supabase CLI](https://supabase.com/docs/guides/cli) (`npm install -g supabase` or see their docs)
- A Gemini API key (preferred) or OpenAI API key (optional fallback; mocks if neither is set)

## Running locally

### 1. Local dependencies (Redis + Supabase)

```bash
docker compose -f infra/docker-compose.yml up -d
```

That Redis is **TCP** (`localhost:6379`). Rate limiting in `apps/web` uses **Upstash Redis REST** (`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`). For local demos you can leave those blank — the BFF **fails open** (allows requests). Production needs real Upstash REST credentials. Limits: `POST /api/query` 20/min, `POST /api/documents` 30/min per user.

Supabase (its own local Docker stack). From `infra/supabase/`:

```bash
cd infra/supabase
supabase start
```

Copy the printed API URL / keys / DB URL into `.env` (see below). Apply migrations with `supabase db reset` if needed.

### 2. Environment variables

```bash
cp .env.example .env
```

### 3. `apps/web` (Next.js)

From the repo root (npm workspaces):

```bash
npm install
npm run dev --workspace apps/web
```

Runs on `http://localhost:3000`. Demo workbench: `/workbench/demo-query`.

See [`apps/web/README.md`](./apps/web/README.md) for lint/test/build details.

### 4. `services/rag-engine` (FastAPI)

```bash
cd services/rag-engine
python -m venv .venv && .venv\Scripts\activate  # or: source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
```

Runs on `http://localhost:8000`; health at `/health`. Missing `GEMINI_API_KEY` / `OPENAI_API_KEY` / `DATABASE_URL` fall back to mock providers.

### 5. `packages/shared-types`

Consumed by `apps/web` as a workspace dependency (source entry via Next `transpilePackages`).

```bash
npm run typecheck --workspace packages/shared-types
```

## CI / CD

GitHub Actions (blueprint §18):

| Workflow | Trigger | What it does |
|---|---|---|
| [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) | `pull_request` + `push` to `main` / `develop` | **web:** `npm ci` (workspaces), shared-types typecheck, lint, typecheck, Vitest with `--coverage` (`@vitest/coverage-v8`, no hard thresholds), Next build with placeholder `NEXT_PUBLIC_*` env. **rag-engine:** pip + `ruff` + `pytest --cov=app` via `requirements-dev.txt`. |
| [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) | After **CI succeeds** on a **push** to `main` (`workflow_run`) | `curl` Vercel + Render **deploy hooks** if the secrets below are set; skips with a notice when unset (does not fail the workflow). |

### Running tests

```bash
# Web (Vitest + RTL). Use --coverage locally the same way CI does.
npm test --workspace apps/web
npm run test:coverage --workspace apps/web

# rag-engine (pytest + pytest-cov)
cd services/rag-engine
pip install -r requirements-dev.txt
pytest --cov=app --cov-report=term-missing
```

Vitest is configured for low-RAM Windows hosts (`pool: forks`, `maxWorkers: 1`). CI runs `npm run test:coverage`; coverage is collected but does not fail the build on thresholds.

### Repository secrets (GitHub → Settings → Secrets and variables → Actions)

| Secret | Purpose |
|---|---|
| `VERCEL_DEPLOY_HOOK_URL` | Vercel Deploy Hook URL for `apps/web` (optional until production deploy) |
| `RENDER_DEPLOY_HOOK_URL` | Render Deploy Hook URL for `services/rag-engine` (optional until production deploy) |

Do **not** commit real hook URLs or API keys. App runtime secrets (Supabase, Gemini, Upstash, etc.) belong in Vercel/Render env settings, not in these workflows. Full platform wiring is tracked under `feature/deployment`.

## Branching / workflow

One branch per feature, PR into `main`, no direct commits to `main`. Conventional Commits throughout (`feat:`, `fix:`, `chore:`, `docs:`, `test:`). See blueprint section 23 for the full suggested feature-branch sequence.
