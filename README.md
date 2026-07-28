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

## Deployment

Production is split across the same two runtime surfaces used in development:

- `apps/web` deploys to **Vercel**
- `services/rag-engine` deploys to **Render**
- Supabase provides **Auth**, **Postgres/pgvector**, and **Storage**
- Upstash Redis provides the **REST-backed** rate-limiter used by the Next.js BFF

There is no checked-in `vercel.json` or `render.yaml` right now. The current repo already matches the hosted shape, so the only required work is wiring the correct root directories, build/runtime settings, and environment variables in each platform UI.

### 1. Deploy `services/rag-engine` to Render

Create a **Web Service** on Render using **Docker** with the service root set to:

```text
services/rag-engine
```

Use the checked-in `services/rag-engine/Dockerfile`. It already starts uvicorn from `app.main:app`, binds to `0.0.0.0`, and reads Render's injected `$PORT` automatically.

Recommended environment variables for Render:

| Var | Required | Notes |
|---|---|---|
| `ENVIRONMENT` | Yes | Set to `production` |
| `LOG_LEVEL` | Yes | Usually `INFO` |
| `CORS_ORIGINS` | Yes | Comma-separated browser origins allowed to call the API. Include your Vercel app URL, e.g. `https://your-app.vercel.app` |
| `GEMINI_API_KEY` | Yes for real AI behavior | Preferred provider for embeddings + generation |
| `DATABASE_URL` | Yes for real retrieval/ingestion | Use the **Supabase transaction pooler** connection string, not a direct local/dev URL |
| `SUPABASE_URL` | Yes | Used for JWKS-based JWT verification in production |
| `SUPABASE_JWT_SECRET` | Optional | Only for older Supabase projects still using the legacy shared-secret flow |
| `RETRIEVAL_MIN_SCORE` | Optional | Default `0.5` |
| `MAX_CONTEXT_TOKENS` | Optional | Default `3000` |
| `OPENAI_API_KEY` | Optional | Fallback only when Gemini is unset |

For `DATABASE_URL`, use Supabase's **transaction pooler** connection string from your project's database settings. That is the safest default for a hosted web-service deployment and avoids guessing between direct/session-pooled variants.

After deploy, confirm:

- `GET https://<your-render-service>/health` returns `200`
- `CORS_ORIGINS` includes the final Vercel origin
- expect **cold starts on Render free tier**; the first request after idle time may be noticeably slower

### 2. Configure Supabase for hosted auth

In **Supabase Auth URL Configuration**, set:

- **Site URL** = your deployed web origin, for example `https://your-app.vercel.app`
- **Redirect URL** = `https://your-app.vercel.app/api/auth/callback`

That callback route is implemented in `apps/web` and is the redirect target used by the GitHub OAuth flow and other Supabase auth code exchanges.

### 3. Deploy `apps/web` to Vercel

Create/import the Vercel project with the root directory set to:

```text
apps/web
```

Vercel can use the existing workspace app without extra metadata files. Set the framework to Next.js if Vercel does not detect it automatically.

Required or commonly needed environment variables for Vercel:

| Var | Required | Notes |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | Yes | The public origin of the deployed web app, e.g. `https://your-app.vercel.app` |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL exposed to the browser |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Browser-safe Supabase anon key |
| `RAG_ENGINE_URL` | Yes | Base URL of the deployed Render service, e.g. `https://your-rag-engine.onrender.com` |
| `UPSTASH_REDIS_REST_URL` | Recommended for production | Needed for real rate limiting |
| `UPSTASH_REDIS_REST_TOKEN` | Recommended for production | Needed for real rate limiting |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | Only if your current server-side flows still need elevated Supabase access; never expose it to the browser |
| `RATE_LIMIT_DISABLED` | Optional | Leave unset in production unless intentionally disabling limits |

Notes:

- `RAG_ENGINE_URL` is used by the Next.js BFF routes that relay `/api/query` and schedule `/api/ingest`
- if Upstash vars are unset, the app **fails open** for rate limiting; that is useful locally, but production should set the real REST credentials
- `SUPABASE_SERVICE_ROLE_KEY` is documented for completeness in the shared env template, but do not set it unless you explicitly need a privileged server-side path

### 4. Production bring-up checklist

1. Deploy Render first and copy the live service URL.
2. Set `RAG_ENGINE_URL` in Vercel to that Render URL.
3. Set `NEXT_PUBLIC_APP_URL` in Vercel to the final Vercel origin.
4. Add the Vercel origin to Render `CORS_ORIGINS`.
5. Add the same Vercel origin to Supabase **Site URL** and add `https://<vercel-domain>/api/auth/callback` as the auth **Redirect URL**.
6. Use the Supabase **transaction pooler** string for Render `DATABASE_URL`.
7. Set real Upstash REST credentials in Vercel if you want production rate limiting enabled from day one.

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

Do **not** commit real hook URLs or API keys. App runtime secrets (Supabase, Gemini, Upstash, etc.) belong in Vercel/Render env settings, not in these workflows.

## Branching / workflow

One branch per feature, PR into `main`, no direct commits to `main`. Conventional Commits throughout (`feat:`, `fix:`, `chore:`, `docs:`, `test:`). See blueprint section 23 for the full suggested feature-branch sequence.
