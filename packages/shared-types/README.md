# @ragscope/shared-types

Shared TypeScript types and [zod](https://github.com/colinhacks/zod) schemas for the RAG Workbench monorepo. This package is the single source of truth for the contracts shared between `apps/web` (Next.js BFF) and the SSE payloads produced by `services/rag-engine` (FastAPI).

The FastAPI service is Python and does not import this package directly — its Pydantic models are expected to mirror these shapes by hand (see field-level comments in each schema for the mapping). Keeping both in sync is a manual but deliberate seam: it avoids a codegen step for a project of this size while still giving `apps/web` full runtime validation + inferred types for anything that crosses the network boundary.

## What's in here

| Module | Contents |
|---|---|
| `document.ts` | `Document`, `DocumentChunk` — mirrors the `documents` / `document_chunks` tables |
| `query.ts` | `Query`, `QueryPipelineEvent` — mirrors the `queries` / `query_pipeline_events` tables |
| `retrieval.ts` | `RetrievedChunk` — the chunk citation shape embedded in `pipeline.stage` retrieval payloads |
| `sse-events.ts` | `pipeline.stage`, `pipeline.token`, `pipeline.done`, `pipeline.error` — the SSE event contract relayed from FastAPI through Next.js to the browser |
| `errors.ts` | `ApiError` — the `{ error: { code, message } }` shape returned by every Next.js API route on failure |

Every exported schema has a matching inferred TypeScript type of the same name (e.g. `DocumentSchema` -> `Document`), so consumers can either validate at runtime (`DocumentSchema.parse(json)`) or just import the type for compile-time shape checking.

## Usage

```ts
import { DocumentSchema, type Document } from "@ragscope/shared-types";

const doc: Document = DocumentSchema.parse(await res.json());
```

```ts
import { PipelineSSEEventSchema } from "@ragscope/shared-types";

const parsed = PipelineSSEEventSchema.safeParse(JSON.parse(rawSseData));
if (parsed.success) {
  // parsed.data.event is narrowed to one of the four pipeline.* events
}
```

## Scripts

- `npm run build` — emits `dist/` (JS + `.d.ts`) via `tsc`
- `npm run typecheck` — type-checks without emitting
