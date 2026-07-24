# RAG Workbench (RAGScope)

An interactive RAG pipeline observatory — document chunking, vector retrieval,
context assembly, and LLM generation visualized live instead of hidden behind
a spinner. See [`RAG_Workbench_Blueprint.md`](./RAG_Workbench_Blueprint.md)
for the full architecture write-up.

This is an npm-workspaces monorepo:

```
apps/
  web/              Next.js 14 App Router frontend + BFF (this branch)
packages/
  shared-types/      Types shared between apps/web and services/rag-engine
services/
  rag-engine/         FastAPI AI microservice (future branch)
infra/                Local dev infra (docker-compose, etc.)
```

## Getting started

```bash
npm install
npm run dev --workspace apps/web
```

See [`apps/web/README.md`](./apps/web/README.md) for details on running,
testing, and building the web app.

## Branch status

This branch (`feature/nextjs-scaffold`) scaffolds the Next.js app: App Router
structure, Tailwind design system, local UI kit (no external UI library),
the Pipeline Canvas / Token Stream / Context Inspector shells with mock data,
and the workspace/test setup. Supabase auth, the FastAPI service, and live
SSE wiring land on subsequent feature branches per the blueprint's suggested
sequence (section 23).
