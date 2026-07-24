import type { DocumentSummary, RetrievedChunk } from "@ragscope/shared-types";

export const mockDocuments: DocumentSummary[] = [
  {
    id: "doc_9f21",
    title: "pgvector-cosine-similarity-notes.md",
    sourceType: "md",
    status: "ready",
    chunkCount: 42,
    createdAt: "2026-07-18T09:14:00Z",
  },
  {
    id: "doc_3ab7",
    title: "rag-workbench-blueprint.pdf",
    sourceType: "pdf",
    status: "ready",
    chunkCount: 118,
    createdAt: "2026-07-19T14:02:00Z",
  },
  {
    id: "doc_e620",
    title: "supabase-row-level-security.txt",
    sourceType: "txt",
    status: "processing",
    chunkCount: 0,
    createdAt: "2026-07-22T11:47:00Z",
  },
  {
    id: "doc_140c",
    title: "openai-streaming-completions-guide",
    sourceType: "url",
    status: "ready",
    chunkCount: 27,
    createdAt: "2026-07-22T18:31:00Z",
  },
  {
    id: "doc_77d4",
    title: "fastapi-background-tasks.md",
    sourceType: "md",
    status: "failed",
    chunkCount: 0,
    createdAt: "2026-07-23T08:05:00Z",
  },
];

export const mockRetrievedChunks: RetrievedChunk[] = [
  {
    id: "chunk_014",
    documentId: "doc_3ab7",
    documentTitle: "rag-workbench-blueprint.pdf",
    chunkIndex: 14,
    content:
      "pgvector (inside Supabase Postgres) removes an entire piece of infra that isn't needed at this scale — a real, defensible engineering choice, not a shortcut.",
    score: 0.912,
  },
  {
    id: "chunk_027",
    documentId: "doc_9f21",
    documentTitle: "pgvector-cosine-similarity-notes.md",
    chunkIndex: 27,
    content:
      "Cosine similarity search over document_chunks.embedding uses an ivfflat index; top-k retrieval (k=5) balances recall against query latency.",
    score: 0.878,
  },
  {
    id: "chunk_003",
    documentId: "doc_3ab7",
    documentTitle: "rag-workbench-blueprint.pdf",
    chunkIndex: 3,
    content:
      "Next.js app owns UI, auth, document CRUD, and the BFF API; a single FastAPI service owns the RAG pipeline end to end.",
    score: 0.841,
  },
  {
    id: "chunk_091",
    documentId: "doc_140c",
    documentTitle: "openai-streaming-completions-guide",
    chunkIndex: 91,
    content:
      "Server-sent events stream partial completion deltas; the client should buffer tokens and flush on animation frame boundaries for smooth rendering.",
    score: 0.803,
  },
];

export const mockAnswerTokens: string[] = (
  "Based on the retrieved context, the workbench keeps the vector store inside " +
  "the same Postgres instance via pgvector rather than standing up a dedicated " +
  "vector database. Retrieval runs a cosine-similarity search over the top " +
  "five chunks, which are then assembled into a context window with citations " +
  "preserved, before the prompt is streamed to the model."
).split(/(?<=\s)/);

export const mockContextPayload = {
  query_id: "qry_5c2f9d",
  prompt: "How does the workbench store and search embeddings?",
  retrieval: {
    top_k: 5,
    similarity_metric: "cosine",
    threshold: 0.75,
  },
  chunks: mockRetrievedChunks.map((chunk) => ({
    id: chunk.id,
    document_id: chunk.documentId,
    document_title: chunk.documentTitle,
    chunk_index: chunk.chunkIndex,
    score: chunk.score,
    content: chunk.content,
  })),
  assembled_context_tokens: 612,
  system_prompt:
    "Answer only from the provided context. Cite chunk ids. If retrieval confidence is low, say so explicitly.",
};

export interface StageLatency {
  stage: "embed" | "retrieve" | "assemble_context" | "generate";
  latencyMs: number;
}

export const mockStageLatencies: StageLatency[] = [
  { stage: "embed", latencyMs: 84 },
  { stage: "retrieve", latencyMs: 142 },
  { stage: "assemble_context", latencyMs: 31 },
  { stage: "generate", latencyMs: 1573 },
];
