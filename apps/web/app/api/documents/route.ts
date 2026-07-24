import { NextResponse } from "next/server";
import type { DocumentSummary } from "@ragscope/shared-types";

/**
 * Thin stub for the scaffold branch. Real implementation (feature/
 * document-ingestion) will: verify the session, list `documents` scoped by
 * RLS to auth.uid(), and proxy uploads to the FastAPI rag-engine for
 * chunking + embedding.
 */
export async function GET() {
  const documents: DocumentSummary[] = [];
  return NextResponse.json({ documents });
}

export async function POST() {
  return NextResponse.json(
    { error: { code: "not_implemented", message: "Document ingestion lands on feature/document-ingestion." } },
    { status: 501 }
  );
}
