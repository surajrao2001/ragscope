# RAGScope — `apps/web`

Next.js 14 (App Router) frontend + BFF for the RAG Workbench. This branch
(`feature/nextjs-scaffold`) scaffolds the app shell, design system, local UI
kit, and the three signature workbench surfaces — Pipeline Canvas, Token
Stream, Context Inspector — wired to a Zustand store and driven by a scripted
mock pipeline run so the whole UI is interactive today, before the real
FastAPI service and SSE relay exist.

## Stack

- **Next.js 14** App Router + TypeScript
- **Tailwind CSS v4** (CSS-first `@theme`, no `tailwind.config.js` needed) — see the design tokens in `app/globals.css`
- **React Flow (`@xyflow/react`)** for `PipelineCanvas`
- **Monaco Editor (`@monaco-editor/react`)** for `ContextInspector` (loads from a CDN by default — fine for local dev; self-hosting the editor assets is a one-line loader config change if needed later)
- **TanStack Query** — server-cache provider wired at the root, ready for real API calls
- **Zustand** — `lib/store/pipelineStore.ts`, the streaming/pipeline-state skeleton the real SSE relay will dispatch into
- **Vitest + React Testing Library** for tests

No UI component library is used — everything under `components/ui/` is a
local, dependency-free primitive (per this branch's constraints).

## Getting started

From the monorepo root:

```bash
npm install
npm run dev --workspace apps/web
```

Or from `apps/web` directly:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Try:

- `/` — marketing landing (brand + pipeline overview)
- `/login` — auth UI (not wired to Supabase yet — see Assumptions)
- `/documents` — mock document list
- `/workbench/demo-query` — the main workbench: click **Run demo query** to
  drive the pipeline canvas, token stream, and context inspector through a
  scripted replay of a real query lifecycle

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Next.js dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint (`next/core-web-vitals`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test` | Run the Vitest suite once |
| `npm run test:coverage` | Vitest once with `@vitest/coverage-v8` (no hard thresholds) |
| `npm run test:watch` | Vitest in watch mode |

## Environment variables

Copy `.env.example` to `.env.local` (and/or the monorepo root `.env.example`).

Core hosted env vars:

| Var | Required in Vercel | Purpose |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | Yes | Public web origin, used for auth redirects and deployment-aware URLs |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Browser-safe Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Browser-safe Supabase anon key |
| `RAG_ENGINE_URL` | Yes | Base URL for the deployed `services/rag-engine` Render service |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | Server-only elevated Supabase access if a future server path needs it; do not expose to the browser |

Server-only Upstash REST vars for rate limiting (after auth on cost-heavy
routes):

| Var | Purpose |
|---|---|
| `UPSTASH_REDIS_REST_URL` | Upstash Redis REST endpoint (production) |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST token (production) |
| `RATE_LIMIT_DISABLED` | Optional escape hatch (`true` = skip limiting) |

When Upstash vars are unset, the BFF **fails open** so local demos work
without Redis REST. `infra/docker-compose.yml` Redis is TCP-only and does
not satisfy these vars. Limits: query **20/min**, document upload **30/min**.

### Vercel deployment notes

- Set the Vercel project root to `apps/web`
- Set `NEXT_PUBLIC_APP_URL` to the final Vercel domain, for example `https://your-app.vercel.app`
- Set `RAG_ENGINE_URL` to the deployed Render service base URL
- For Supabase Auth, configure:
  - **Site URL** = the same `NEXT_PUBLIC_APP_URL`
  - **Redirect URL** = `https://<your-vercel-domain>/api/auth/callback`
- The GitHub OAuth flow in `LoginForm` redirects users back through `/api/auth/callback`, so that callback URL must exist in Supabase before hosted sign-in works
- Production should set real `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`; otherwise the BFF intentionally fails open on rate limits

## Folder map

```
app/
  (auth)/login/                Auth UI only — no Supabase wiring yet
  (dashboard)/documents/       Document list (mock data)
  (dashboard)/workbench/[queryId]/  Canvas + stream + inspector workbench
  api/                         Thin typed stubs; real logic lands with
                                feature/document-ingestion & feature/sse-streaming
components/
  ui/         Local primitives: Button, Modal, Tabs, FormField, Panel,
              ThemeProvider, StatusBadge
  brand/      Wordmark
  layout/     AppShell, Sidebar, Topbar, local icon set
  canvas/     PipelineCanvas + its React Flow node/edge types
  stream/     TokenStreamView
  inspector/  ContextInspector (Monaco)
lib/
  fonts.ts, providers/, store/, mock/, utils/
tests/        Vitest + RTL specs
```

## Assumptions (scaffold branch)

- **Auth**: `/login` is UI-only. It simulates a round trip and redirects to
  `/documents`. Real Supabase Auth (session cookies, protected routes,
  middleware) lands on `feature/supabase-auth`.
- **API routes**: `app/api/**` are typed 501 stubs (or empty-shape 200s)
  rather than placeholders with fake logic — real behavior lands with
  `feature/document-ingestion` and `feature/sse-streaming`, matching the
  blueprint's SSE event contract (`packages/shared-types`) so the swap is a
  data-source change, not a UI rewrite.
- **Pipeline data**: `PipelineCanvas`, `TokenStreamView`, and
  `ContextInspector` all read from `lib/store/pipelineStore.ts`, populated
  today by `lib/mock/runDemoPipeline.ts` (a scripted timer sequence). This
  keeps the store's shape identical to what the real SSE relay will feed it.
