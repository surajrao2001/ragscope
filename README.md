# RAG Workbench (ragscope)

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
                  OpenAI API (embeddings + gpt-4o-mini streaming)
```

| Layer | Choice |
|---|---|
| Frontend + BFF | Next.js 14 (App Router), TypeScript, Tailwind, React Flow, TanStack Query, Zustand |
| AI microservice | Python 3.11 + FastAPI (chunking, embeddings, retrieval, orchestration, SSE emission) |
| Database + vector store | Supabase Postgres with `pgvector` (no separate vector DB) |
| Auth | Supabase Auth (JWT, verified independently by both Next.js and FastAPI) |
| Cache / rate limiting | Upstash Redis (HTTP-based, serverless-friendly) |
| LLM / embeddings | OpenAI `gpt-4o-mini` + `text-embedding-3-small`, behind a swappable `LLMProvider` interface |

The SSE contract that ties the AI microservice to the browser (`pipeline.stage`, `pipeline.token`, `pipeline.done`, `pipeline.error`) and every shared data shape (`Document`, `DocumentChunk`, `Query`, `QueryPipelineEvent`, the `{ error: { code, message } }` API error shape) are defined once, as zod schemas, in [`packages/shared-types`](./packages/shared-types).

### UI primitives are local, not from `my-ui-library`

The blueprint (section 24) originally scoped pulling generic primitives (`Button`, `Modal`, `Tabs`, `FormField`, `ThemeProvider`) from the author's published `@surajrao/my-ui-library` package. **That plan is not followed in this repo**: all UI primitives live locally under `apps/web` instead. This is a deliberate call to avoid taking on an external dependency-version and release-cadence risk for the workbench while its own UI is still taking shape — not an oversight. Revisit only once `my-ui-library` primitives are genuinely stable and a second real consumer need re-emerges.

## Monorepo layout

```
ragscope/
├── apps/web/                       # Next.js app (owned by a separate scaffold task)
├── services/rag-engine/            # FastAPI AI microservice (owned by a separate scaffold task)
├── packages/shared-types/          # @ragscope/shared-types — zod schemas + TS types shared across the repo
├── infra/
│   ├── docker-compose.yml          # local Redis only; Supabase runs via `supabase start`
│   └── supabase/migrations/        # SQL migrations applied to the Supabase Postgres instance
├── .github/PULL_REQUEST_TEMPLATE.md
├── .env.example                    # every env var needed across web + rag-engine + supabase + upstash + openai
└── RAG_Workbench_Blueprint.md      # full architecture blueprint
```

## Prerequisites

- Node.js 20+ and npm
- Python 3.11+
- Docker (for local Redis and for the Supabase CLI's local stack)
- [Supabase CLI](https://supabase.com/docs/guides/cli) (`npm install -g supabase` or see their docs)
- An OpenAI API key

## Running locally

### 1. Local dependencies (Redis + Supabase)

Redis (via docker-compose):

```bash
docker compose -f infra/docker-compose.yml up -d
```

Supabase (its own local Docker stack — Postgres + pgvector + Auth + Storage + Studio). Run this from `infra/supabase/`:

```bash
cd infra/supabase
supabase start
```

`supabase start` prints local `API URL`, `anon key`, `service_role key`, and DB connection string — copy those into your `.env` files (see below). The migration in `infra/supabase/migrations/001_initial.sql` is applied automatically on `supabase start` / `supabase db reset`.

### 2. Environment variables

Copy the root example and fill in real values:

```bash
cp .env.example .env
```

`.env.example` documents every variable needed across `apps/web`, `services/rag-engine`, Supabase, Upstash, and OpenAI. Each app also reads its own `.env.local` / `.env` (Next.js and FastAPI conventions differ) — copy the relevant subset once those apps are scaffolded.

### 3. `apps/web` (Next.js)

```bash
cd apps/web
npm install
npm run dev
```

Runs on `http://localhost:3000` by default.

### 4. `services/rag-engine` (FastAPI)

```bash
cd services/rag-engine
python -m venv .venv && source .venv/bin/activate  # or .venv\Scripts\activate on Windows
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Runs on `http://localhost:8000` by default; `apps/web` proxies query/SSE requests to it via `RAG_ENGINE_URL`.

> Note: `apps/web` and `services/rag-engine` are scaffolded in their own feature branches/PRs — this repo state may not yet contain their full source if you're looking at `feature/shared-infra` in isolation.

### 5. `packages/shared-types`

Consumed by `apps/web` as a workspace dependency. To build it standalone:

```bash
cd packages/shared-types
npm install
npm run build
```

## Branching / workflow

One branch per feature, PR into `main`, no direct commits to `main`. Conventional Commits throughout (`feat:`, `fix:`, `chore:`, `docs:`, `test:`). See blueprint section 23 for the full suggested feature-branch sequence.
