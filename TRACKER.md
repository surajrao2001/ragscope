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
- [x] `feature/gemini-provider` — Gemini default for embeddings (`gemini-embedding-001` @ 1536) + streaming LLM (`gemini-2.5-flash`); OpenAI optional fallback; mock/fake when neither key is set

### Plan (`feature/pipeline-canvas`)
1. [x] Audit canvas vs live store — extracted `buildNodes`/`buildEdges`/`statusOf` into `components/canvas/pipelineGraph.ts`; edges now flag `error` when either endpoint failed (brackets the break point), and the `end` terminal falls back to `connection === "error"` so it doesn't sit at "pending" forever when an upstream stage fails and `generate` never runs
2. [x] Enrich stage nodes for live data — `retrieve` shows `store.chunks.length` once it succeeds, `assemble_context` shows a low-confidence callout (the `low_confidence` SSE flag was previously dropped after synthesizing the `generate` transition; now also stored on `stages.assemble_context.lowConfidence`), errored stage nodes swap their description for the store's `errorMessage`, latency already always rendered (kept as-is)
3. [x] Motion polish — kept the existing active-edge dash animation, added a red `pipeline-edge-error` style, and `PipelineCanvas` now bumps a `key` on `<ReactFlow>` when `connection` transitions into `connecting`/`streaming`, which re-triggers its mount-time `fitView` as a soft recenter for each new run
4. [x] Re-added `PipelineCanvas` smoke tests with `vi.mock("@xyflow/react")` (avoids the prior OOM) plus a pure-function suite for `pipelineGraph.ts`
5. Workbench layout unchanged (not needed for this pass)
6. [x] Update TRACKER; commit only on this branch

## Up next
- [ ] `feature/context-inspector` (wire live payloads; UI shell exists)
- [ ] `feature/rate-limiting`
- [ ] `feature/ci-cd`
- [ ] `feature/tests`
- [ ] `feature/deployment`
