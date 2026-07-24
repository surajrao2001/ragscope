import { NextResponse } from "next/server";
import type { DocumentSummary } from "@ragscope/shared-types";
import { getSessionUser } from "@/lib/auth/getSessionUser";
import { apiError } from "@/lib/auth/apiError";

export const dynamic = "force-dynamic";

/**
 * Thin stub for the scaffold branch. Real implementation (feature/
 * document-ingestion) will: list `documents` scoped by RLS to auth.uid(),
 * and proxy uploads to the FastAPI rag-engine for chunking/embedding.
 * Session verification (this branch's scope) is wired now so later
 * branches only need to add the actual data access.
 */
export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return apiError("unauthorized", "Sign in to view your documents.", 401);
  }

  const documents: DocumentSummary[] = [];
  return NextResponse.json({ documents });
}

export async function POST() {
  const user = await getSessionUser();
  if (!user) {
    return apiError("unauthorized", "Sign in to upload documents.", 401);
  }

  return apiError("not_implemented", "Document ingestion lands on feature/document-ingestion.", 501);
}
