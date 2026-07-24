# Interactive RAG Workbench & Query Inspector
## Technical Architecture Blueprint

**Prepared for:** Portfolio Engineering Project
**Role:** Lead Frontend Engineer / Solo Full-Stack Builder
**Document Type:** Engineering Design Report (v1.0)

---

## 0. Executive Summary

The RAG Workbench is a developer tool that makes Retrieval-Augmented Generation pipelines observable: document chunking, vector retrieval, context assembly, and LLM generation are all visualized live on an interactive canvas instead of hidden behind a spinner.

This blueprint chooses a **modular monolith (Next.js) + a single dedicated AI microservice (Python/FastAPI)** rather than full microservices, because the latter would add operational overhead with zero benefit at this scale while a pure monolith would force AI/ML logic that's naturally Python-shaped (chunking, embeddings, LangChain-style orchestration) into a TypeScript runtime. Everything is built on free tiers so it's fully deployable at $0/month, with a clear, explained path to scale if it ever needed to.

This document intentionally skips sections that don't apply at this project's scope (e.g. self-hosted model serving, a message queue) and explains why in each case, rather than including them for the sake of a checklist.

---

## 1. Architecture Decision

**Chosen: Modular Monolith (Next.js) + one dedicated AI microservice (FastAPI)** — not full microservices.

| Option | Verdict | Reasoning |
|---|---|---|
| Pure monolith (everything in Next.js) | ❌ Rejected | RAG/embedding logic is Python-native territory (tokenizers, embedding libs, future LangChain/LlamaIndex use). Forcing it into Node loses ecosystem leverage. |
| Full microservices (auth service, document service, retrieval service, generation service, gateway...) | ❌ Rejected | Massive overkill for a portfolio project — adds deployment surfaces, network hops, and free-tier cost/complexity with no real payoff at this traffic level. Also reads as over-engineering to a senior reviewer, not maturity. |
| **Modular monolith + 1 AI microservice** | ✅ **Chosen** | Next.js app owns UI, auth, document CRUD, and the BFF (Backend-for-Frontend) API. A single Python FastAPI service owns the RAG pipeline (chunking → embed → retrieve → generate). Clean seam, minimal ops surface, and it demonstrates you know *when* to split a service out — which is a stronger signal than defaulting to microservices everywhere. |

This is presented as a decision with tradeoffs, not a default — call this out explicitly in interviews; "I chose a modular monolith over microservices because X" is a stronger answer than either extreme chosen by default.

---

## 2. Tech Stack

| Layer | Choice | Why | Free Tier |
|---|---|---|---|
| Frontend | **Next.js 14 (App Router) + TypeScript** | Closes your Next.js gap; SSR for the shareable query-trace pages, CSR for the interactive canvas | Vercel Hobby |
| UI Libraries | Tailwind CSS, React Flow, TanStack Query, Zustand | Tailwind (already know it), React Flow for the pipeline canvas, TanStack Query for server state, Zustand for lightweight client state (streaming buffers) | N/A |
| Editor/Viewer | Monaco Editor | Same editor VS Code uses — for the JSON/context inspector panel | N/A |
| Backend (BFF) | **Next.js Route Handlers** | Auth checks, document CRUD, proxies requests to the AI service, handles SSE relay to the browser | Vercel Hobby |
| AI Microservice | **Python 3.11 + FastAPI** | Chunking, embeddings, vector search orchestration, LLM call + streaming, pipeline event emission | Render free web service (or Fly.io) |
| Database | **PostgreSQL via Supabase** | Relational data + `pgvector` extension for embeddings in the *same* database — no separate vector DB needed | Supabase free tier |
| Vector Store | **pgvector (inside Supabase Postgres)** | Removes an entire piece of infra (e.g. Pinecone/Weaviate) that isn't needed at this scale; a real, defensible engineering choice, not a shortcut | Included in Supabase free tier |
| Auth | **Supabase Auth** | Email/password + OAuth, issues JWTs Next.js and FastAPI can both verify, integrates with Postgres Row-Level Security | Supabase free tier |
| Cache / Rate Limit | **Upstash Redis** | Serverless-friendly (HTTP-based, works from Vercel functions), used for rate limiting + caching repeated embedding lookups | Upstash free tier |
| Queue | **Not used at MVP scope** | Document ingestion is small enough to process synchronously with a FastAPI background task. Adding a queue (e.g. Upstash QStash) now would be unjustified complexity — flagged instead in the Future Roadmap. | — |
| Storage | **Supabase Storage** | Raw uploaded documents (PDF/txt/md) before chunking | Supabase free tier |
| LLM | **OpenAI API (gpt-4o-mini)** with a swappable provider interface | Cheap, fast, industry-recognizable for a portfolio reviewer; swappable so you can demo with Groq/Gemini too | Pay-as-you-go (cents per demo) |
| Embeddings | **OpenAI `text-embedding-3-small`** | 1536-dim, cheap, pairs naturally with pgvector | Pay-as-you-go |
| Hosting | Vercel (web) + Render (AI service) + Supabase + Upstash | All have real free tiers suitable for a live portfolio demo | $0/month |

---

## 3. Overall System Architecture

```mermaid
flowchart LR
    User[Browser] -->|HTTPS| Web[Next.js App - Vercel]
    Web -->|REST: auth, CRUD| Web
    Web -->|JWT-authenticated request| AI[FastAPI AI Service - Render]
    Web <-->|SSE stream relay| AI
    Web -->|Postgres queries + RLS| DB[(Supabase Postgres + pgvector)]
    AI -->|vector search + writes| DB
    Web -->|session/JWT verify| Auth[Supabase Auth]
    AI -->|rate limit + cache| Cache[(Upstash Redis)]
    Web -->|rate limit| Cache
    AI -->|embeddings + completion| LLM[OpenAI API]
    Web -->|file upload/download| Storage[(Supabase Storage)]
```

**Request path for a query:** Browser → Next.js (auth check, rate-limit check) → FastAPI (chunk retrieval, embedding, vector search, LLM streaming) → SSE events relayed back through Next.js → Browser renders the pipeline canvas + streaming tokens live.

---

## 4. Component Diagram

```mermaid
flowchart TB
    subgraph Frontend [Next.js Frontend]
        Canvas[Pipeline Canvas - React Flow]
        StreamView[Token Stream Viewer]
        Inspector[Context/JSON Inspector - Monaco]
        Uploader[Document Uploader]
        AuthUI[Auth Pages]
    end
    subgraph BFF [Next.js Route Handlers]
        AuthMW[Auth Middleware]
        DocAPI[Document API]
        QueryAPI[Query Proxy / SSE Relay]
        RateLimitMW[Rate Limit Middleware]
    end
    subgraph AIService [FastAPI AI Service]
        Chunker[Chunking Module]
        Embedder[Embedding Module]
        Retriever[Vector Retriever]
        Orchestrator[Prompt Orchestrator]
        StreamEmitter[Pipeline Event Emitter]
    end
    Canvas --> QueryAPI
    StreamView --> QueryAPI
    Uploader --> DocAPI
    DocAPI --> Chunker
    QueryAPI --> Orchestrator
    Orchestrator --> Retriever
    Orchestrator --> Embedder
    Orchestrator --> StreamEmitter
    StreamEmitter --> QueryAPI
```

---

## 5. Data Flow Diagram (Query Lifecycle)

```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant N as Next.js (BFF)
    participant F as FastAPI (AI Service)
    participant P as Postgres/pgvector
    participant L as OpenAI

    U->>N: POST /api/query (prompt, docId)
    N->>N: Verify JWT, check rate limit (Redis)
    N->>F: Forward request (SSE connection opened)
    F->>L: Embed the query
    F->>P: Vector similarity search (top-k chunks)
    P-->>F: Matching chunks + scores
    F-->>N: event: pipeline.stage (retrieval complete)
    N-->>U: relay event -> canvas node turns green
    F->>L: Stream completion (context + prompt)
    L-->>F: token stream
    F-->>N: event: pipeline.token (per token)
    N-->>U: relay token -> StreamView renders live
    F-->>N: event: pipeline.done (full trace + latencies)
    N-->>U: relay -> canvas finalizes, inspector populated
```

---

## 6. Database Schema

```sql
-- Users are managed by Supabase Auth (auth.users) — not duplicated here.

create table documents (
    id            uuid primary key default gen_random_uuid(),
    user_id       uuid not null references auth.users(id) on delete cascade,
    title         text not null,
    source_type   text not null check (source_type in ('pdf', 'txt', 'md', 'url')),
    storage_path  text not null,
    status        text not null default 'processing' check (status in ('processing','ready','failed')),
    created_at    timestamptz not null default now()
);

create table document_chunks (
    id            uuid primary key default gen_random_uuid(),
    document_id   uuid not null references documents(id) on delete cascade,
    chunk_index   int not null,
    content       text not null,
    token_count   int not null,
    embedding     vector(1536) not null,
    created_at    timestamptz not null default now()
);
create index on document_chunks using ivfflat (embedding vector_cosine_ops);

create table queries (
    id            uuid primary key default gen_random_uuid(),
    user_id       uuid not null references auth.users(id) on delete cascade,
    document_id   uuid references documents(id) on delete set null,
    prompt        text not null,
    created_at    timestamptz not null default now()
);

-- Powers the pipeline visualizer replay and the observability/debug view
create table query_pipeline_events (
    id            uuid primary key default gen_random_uuid(),
    query_id      uuid not null references queries(id) on delete cascade,
    stage         text not null check (stage in ('embed','retrieve','assemble_context','generate','done','error')),
    status        text not null check (status in ('pending','active','success','error')),
    payload       jsonb,
    latency_ms    int,
    created_at    timestamptz not null default now()
);

-- Row-Level Security: every table scoped to auth.uid() = user_id
alter table documents enable row level security;
alter table queries enable row level security;
create policy "own documents" on documents for all using (auth.uid() = user_id);
create policy "own queries" on queries for all using (auth.uid() = user_id);
```

---

## 7. Folder Structure

```
rag-workbench/
├── apps/
│   └── web/                        # Next.js 14 app
│       ├── app/
│       │   ├── (auth)/login/
│       │   ├── (dashboard)/documents/
│       │   ├── (dashboard)/workbench/[queryId]/
│       │   └── api/
│       │       ├── documents/route.ts
│       │       ├── query/route.ts          # opens SSE relay to FastAPI
│       │       └── query/[id]/trace/route.ts
│       ├── components/
│       │   ├── canvas/PipelineCanvas.tsx
│       │   ├── stream/TokenStreamView.tsx
│       │   └── inspector/ContextInspector.tsx
│       ├── lib/ (supabase client, rate-limit helper, auth middleware)
│       └── tests/ (Jest + RTL)
├── services/
│   └── rag-engine/                 # FastAPI AI microservice
│       ├── app/
│       │   ├── main.py
│       │   ├── chunking.py
│       │   ├── embeddings.py
│       │   ├── retrieval.py
│       │   ├── orchestrator.py
│       │   └── events.py           # SSE event schema
│       ├── tests/ (pytest)
│       └── Dockerfile
├── packages/
│   └── shared-types/               # zod/pydantic-mirrored TS types shared by both apps
├── infra/
│   └── docker-compose.yml          # local dev: redis, (supabase local via CLI)
├── .github/
│   ├── workflows/ci.yml
│   ├── workflows/deploy.yml
│   └── PULL_REQUEST_TEMPLATE.md
├── .gitignore
└── README.md
```

---

## 8. API Design

| Method | Endpoint | Owner | Purpose |
|---|---|---|---|
| POST | `/api/auth/callback` | Next.js | Supabase Auth OAuth callback |
| POST | `/api/documents` | Next.js → FastAPI | Upload + trigger chunking/embedding |
| GET | `/api/documents` | Next.js | List user's documents |
| DELETE | `/api/documents/:id` | Next.js | Delete document + cascade chunks |
| POST | `/api/query` | Next.js → FastAPI | Opens SSE stream for a new query |
| GET | `/api/query/:id/trace` | Next.js | Replay a past query's full pipeline trace (for the inspector/sharing) |

**SSE event contract** (FastAPI → Next.js → Browser):
```
event: pipeline.stage   data: {"stage":"retrieve","status":"active"}
event: pipeline.stage   data: {"stage":"retrieve","status":"success","latency_ms":142,"chunks":[...]}
event: pipeline.token   data: {"token":"The"}
event: pipeline.done    data: {"query_id":"...","total_latency_ms":1830}
event: pipeline.error   data: {"stage":"generate","message":"..."}
```

---

## 9. Authentication Flow

```mermaid
sequenceDiagram
    participant U as Browser
    participant S as Supabase Auth
    participant N as Next.js Middleware
    participant F as FastAPI

    U->>S: Sign in (email/password or OAuth)
    S-->>U: JWT (access + refresh token, httpOnly cookie)
    U->>N: Request with cookie
    N->>N: Verify JWT signature + expiry
    N->>F: Forward request with JWT in Authorization header
    F->>F: Verify JWT (shared Supabase JWT secret)
    F-->>N: Authorized response
```

- Next.js holds the session (httpOnly cookies via Supabase SSR helpers) — the browser never handles raw tokens.
- FastAPI is stateless: it verifies the same JWT independently rather than trusting Next.js blindly, so the AI service is safe to call directly if ever exposed.

---

## 10. AI Pipeline

1. **Ingestion:** Document uploaded → stored in Supabase Storage → FastAPI background task chunks it (semantic or fixed-size chunking) → embeds each chunk → writes to `document_chunks`.
2. **Query:** User submits a prompt → FastAPI embeds the query → pgvector cosine similarity search (top-k, e.g. k=5) → chunks assembled into a context window with source citations preserved.
3. **Generation:** Context + prompt sent to OpenAI with streaming enabled → tokens emitted as SSE events → full trace (every stage, every latency) persisted to `query_pipeline_events` for the inspector and for replay.

## 11. Model Serving Strategy (simplified — no self-hosted models)

At this scale, self-hosting an LLM or embedding model (GPU provisioning, batching, model servers like vLLM) is not justified — API-based serving via OpenAI is cheaper, simpler, and what most real products do until traffic and cost justify a switch. The **AI Pipeline is designed with a provider-agnostic interface** (`LLMProvider` interface in `orchestrator.py`) so swapping in Groq, Gemini, or a self-hosted model later is a config change, not a rewrite — this is the part worth highlighting as forward-looking design.

## 12. Prompt Engineering Strategy

- **System prompt** enforces citation of retrieved chunks only, explicit "I don't know" behavior when retrieval confidence is low (cosine distance threshold).
- **Context assembly** keeps chunk boundaries and source IDs intact so citations in the response can be mapped back to a specific chunk node in the canvas.
- **Guardrails:** max context tokens enforced before the call; a fallback prompt template if the primary template's token budget is exceeded.

---

## 13. Security Best Practices

- Row-Level Security on every Postgres table — never trust the app layer alone.
- JWT verified independently by both Next.js and FastAPI (defense in depth).
- File upload validation: type allow-list, size limits, virus/malware scan step noted as a future addition.
- Secrets (OpenAI key, Supabase service key, Redis token) in environment variables only, never in the repo — enforce with a pre-commit secret scanner (e.g. `gitleaks`).
- CORS locked to the deployed frontend origin on the FastAPI service.

## 14. Logging

- Structured JSON logs (`structlog` in FastAPI, `pino` in Next.js) — every log line includes `query_id`/`request_id` for correlation across both services.

## 15. Monitoring

- Free tier: Vercel Analytics (frontend), Render's built-in metrics (AI service), Supabase's built-in dashboard (DB). For a portfolio project this is sufficient; Sentry's free tier is a good add for error tracking.

## 16. Rate Limiting

- Upstash Redis, sliding-window limiter (e.g. `@upstash/ratelimit`) applied at the Next.js middleware layer per user ID — protects the OpenAI cost surface, which matters far more on a free-tier personal project than raw traffic volume.

---

## 17. Scalability Strategy

Presented honestly for a portfolio project, not inflated:
- **Today:** Modular monolith handles this comfortably to thousands of users.
- **Next step (10k–100k users):** Split read-heavy vector search into its own horizontally-scaled FastAPI instance behind a load balancer; move rate-limit/cache to a dedicated Redis cluster.
- **Millions of users (theoretical):** pgvector would likely be replaced with a dedicated vector DB (e.g. Qdrant/Pinecone) for sharding; the AI microservice would split into ingestion vs. query-serving services; a real message queue (SQS/Kafka) would replace synchronous ingestion. This is deliberately framed as a roadmap, not built now — building it now would be over-engineering for a portfolio project's actual traffic.

## 18. CI/CD Pipeline

```yaml
# .github/workflows/ci.yml
name: CI
on: [pull_request, push]
jobs:
  web:
    runs-on: ubuntu-latest
    defaults: { run: { working-directory: apps/web } }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npm ci
      - run: npm run lint
      - run: npm run typecheck
      - run: npm test -- --coverage
      - run: npm run build

  rag-engine:
    runs-on: ubuntu-latest
    defaults: { run: { working-directory: services/rag-engine } }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: "3.11" }
      - run: pip install -r requirements.txt
      - run: ruff check .
      - run: pytest --cov
```

Deployment is separate (`deploy.yml`), triggered only on merge to `main`, and only after CI passes: Vercel deploy hook for `apps/web`, Render deploy hook for `services/rag-engine`.

## 19. Docker Architecture

- `services/rag-engine/Dockerfile` — the only piece that strictly needs containerizing (Render deploys it as a container).
- `infra/docker-compose.yml` — local dev only: spins up Redis locally; Supabase is run via `supabase start` (its own local Docker stack), not hand-rolled.
- `apps/web` is not containerized — Vercel builds it natively; adding a Dockerfile for it would add no value on that platform.

## 20. Deployment Strategy (Free Hosting)

| Component | Host | Free Tier Notes |
|---|---|---|
| `apps/web` (Next.js) | **Vercel** | Hobby plan, generous for a portfolio demo |
| `services/rag-engine` (FastAPI) | **Render** | Free web service (spins down after inactivity — mention this cold-start tradeoff openly if a reviewer tests it live) |
| Postgres + pgvector + Auth + Storage | **Supabase** | Free tier project |
| Redis | **Upstash** | Free tier, HTTP-based (works from serverless) |
| LLM/Embeddings | **OpenAI** | Pay-as-you-go, cents for demo traffic |

## 21. Error Handling

- FastAPI: every pipeline stage wrapped so a failure emits a `pipeline.error` SSE event with the failing stage identified — the canvas shows exactly where it broke instead of a generic failure.
- Next.js: SSE relay has a reconnect/backoff strategy; API routes return typed error shapes (`{ error: { code, message } }`) consumed consistently by the frontend.
- User-facing: retrieval-confidence-too-low and LLM-provider-down are handled as distinct, explained states — not a generic "something went wrong."

## 22. Future Scaling Roadmap

- Add a real queue (Upstash QStash → SQS) once ingestion volume justifies async processing.
- Swap pgvector for a dedicated vector DB if corpus size or query volume grows significantly.
- Add a second LLM provider behind the existing `LLMProvider` interface for redundancy/cost comparison.
- Add Sentry + full OpenTelemetry tracing across both services once there's real user traffic to trace.

---

## 23. Git & Workflow Setup (do this before writing any code)

```bash
mkdir rag-workbench && cd rag-workbench
git init
echo "node_modules/\n.env*\n__pycache__/\n.next/\ndist/" > .gitignore
git add .gitignore
git commit -m "chore: initialize repository"
git branch -M main
gh repo create rag-workbench --public --source=. --remote=origin
git push -u origin main
```

**Branching model:** one branch per feature, PR into `main`, no direct commits to `main`.

```bash
git checkout -b feature/nextjs-scaffold
# ...work...
git commit -m "feat(web): scaffold Next.js app with App Router and Tailwind"
git push -u origin feature/nextjs-scaffold
gh pr create --title "feat: Next.js app scaffold" --body "Initial Next.js 14 setup with Tailwind + TypeScript"
```

**Suggested feature-branch sequence** (each = its own branch + PR):
1. `feature/nextjs-scaffold` — Next.js app skeleton, Tailwind, base layout
2. `feature/supabase-auth` — Supabase Auth integration + protected routes
3. `feature/fastapi-scaffold` — FastAPI service skeleton + Dockerfile
4. `feature/document-ingestion` — upload → chunk → embed pipeline
5. `feature/vector-retrieval` — pgvector search + context assembly
6. `feature/sse-streaming` — SSE relay + token streaming end-to-end
7. `feature/pipeline-canvas` — React Flow visualizer wired to real events
8. `feature/context-inspector` — Monaco-based JSON/context viewer
9. `feature/rate-limiting` — Upstash Redis rate limiter
10. `feature/ci-cd` — GitHub Actions workflows
11. `feature/tests` — Jest/RTL (web) + pytest (rag-engine)
12. `feature/deployment` — Vercel + Render deploy configuration

Use **Conventional Commits** (`feat:`, `fix:`, `chore:`, `test:`, `docs:`) throughout — it reads well in a portfolio's commit history and is a real signal of engineering discipline.

---

## 24. Shared Component Strategy — What Comes from `my-ui-library`

This project is the first real second consumer of your published `@surajrao/my-ui-library` package. The decision of what to pull from it vs. build locally follows three tests, in order — a component that fails any test stays local to this app:

1. **Domain-Independence Test** — Would the component still make sense with zero references to RAG-specific concepts? A `Button` passes; a canvas node named after a RAG pipeline stage does not.
2. **Reuse Test** — Don't extract into the shared library on first use. Extract once a second real consumer needs it (this project *is* that second consumer for anything already generic in the library) — don't invent new shared components speculatively from this project alone.
3. **Dependency-Weight Test** — Would pulling this into the shared library force every consumer of that library to install a heavy, single-purpose dependency (React Flow, Monaco Editor) they may never use? If yes, it stays local here — or, only if it's genuinely reusable elsewhere too, gets exposed as a separate sub-package later so unrelated consumers aren't forced to pay for it.

**Pull from `@surajrao/my-ui-library` (install it from npm like any real consumer, pin the version deliberately):**
- `Button`, `Modal`, `Tabs`, `FormField` primitives
- `ThemeProvider` (dark/light for the workbench UI)
- `PermissionProvider` / `<Can>` — useful here if the workbench ever distinguishes admin vs. analyst views
- A generic `Card`/`Panel` shell if the pipeline canvas nodes need a consistent container

**Keep local to this project (do not push into the shared library):**
- `PipelineCanvas` and its React Flow node types — tied to RAG-specific stage names and payload shapes; fails the Domain-Independence Test
- `TokenStreamView` — tied to this project's specific SSE token event contract
- `ContextInspector` (Monaco-based) — tied to this project's JSON payload shape, and Monaco is a heavy dependency that shouldn't become a forced install for every `my-ui-library` consumer

Actually consuming your own published package here (rather than copy-pasting components) is itself a portfolio signal worth mentioning in interviews — it shows the library is dogfooded in a second real project, not just a standalone demo.

---

*End of blueprint. Ready to be broken into a Cursor build prompt whenever you are.*
