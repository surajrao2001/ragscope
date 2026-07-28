import { NextResponse, after } from "next/server";
import type { DocumentSourceType, DocumentStatus, DocumentSummary } from "@ragscope/shared-types";
import { getSessionUser } from "@/lib/auth/getSessionUser";
import { apiError } from "@/lib/auth/apiError";
import {
  checkRateLimit,
  rateLimitExceededResponse,
  resolveRateLimitIdentifier,
} from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { SupabaseEnvError } from "@/lib/supabase/env";
import { buildStoragePath, DOCUMENTS_BUCKET } from "@/lib/documents/constants";
import { scheduleIngestion } from "@/lib/documents/ingest";
import { validateUpload } from "@/lib/documents/validateUpload";

export const dynamic = "force-dynamic";

interface DocumentRow {
  id: string;
  title: string;
  source_type: DocumentSourceType;
  status: DocumentStatus;
  created_at: string;
  document_chunks?: { count: number }[] | null;
}

function toDocumentSummary(row: DocumentRow): DocumentSummary {
  return {
    id: row.id,
    title: row.title,
    sourceType: row.source_type,
    status: row.status,
    chunkCount: row.document_chunks?.[0]?.count ?? 0,
    createdAt: row.created_at,
  };
}

/**
 * Lists the current user's documents, scoped by RLS to `auth.uid()` (the
 * "own documents" policy in `001_initial.sql`) -- the query below has no
 * explicit `user_id` filter because Postgres enforces it regardless.
 */
export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return apiError("unauthorized", "Sign in to view your documents.", 401);
  }

  let supabase;
  try {
    supabase = await createClient();
  } catch (error) {
    if (error instanceof SupabaseEnvError) {
      return apiError(error.code, error.message, 503);
    }
    throw error;
  }

  const { data, error } = await supabase
    .from("documents")
    .select("id, title, source_type, status, created_at, document_chunks(count)")
    .order("created_at", { ascending: false });

  if (error) {
    return apiError("documents_fetch_failed", error.message, 500);
  }

  const documents: DocumentSummary[] = ((data ?? []) as DocumentRow[]).map(toDocumentSummary);
  return NextResponse.json({ documents });
}

/**
 * Uploads a document: validates it, writes the raw bytes to Storage, and
 * inserts the `documents` row (`status: "processing"`) -- then returns
 * `201` immediately. The hand-off to the FastAPI rag-engine (which itself
 * only chunks/embeds in a `BackgroundTask` after acking) is scheduled via
 * `after()` instead of being awaited here: the actual latency the user was
 * feeling wasn't chunk/embed time (that already ran off-request), it was
 * this route awaiting the network round trip to the rag-engine -- DNS/TLS
 * plus a possible cold start on a spun-down free-tier instance -- for no
 * benefit, since nothing in that response is used before replying to the
 * browser. `after()` keeps the invocation alive until the callback
 * settles, so the ingest request is still guaranteed to be sent even
 * though the client already has its response (blueprint §10, §21).
 *
 * If scheduling the ingest job itself fails (not the ingest job -- that
 * runs in the background and updates status on its own), the document
 * row is flipped to `failed` after the fact; the client picks that up via
 * the Realtime subscription (or its polling fallback) rather than from
 * this response, so the UI never shows an indefinite "processing" state
 * for something that never actually started.
 */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return apiError("unauthorized", "Sign in to upload documents.", 401);
  }

  // Sliding window 30/min per user (blueprint §16) — slightly higher than
  // /api/query since uploads are less LLM-costly but still storage-heavy.
  const rate = await checkRateLimit("documents", resolveRateLimitIdentifier(user.id, request));
  if (!rate.allowed) {
    return rateLimitExceededResponse(rate.retryAfterSeconds);
  }

  let supabase;
  try {
    supabase = await createClient();
  } catch (error) {
    if (error instanceof SupabaseEnvError) {
      return apiError(error.code, error.message, 503);
    }
    throw error;
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return apiError("invalid_body", "Expected multipart/form-data with a 'file' field.", 400);
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return apiError("missing_file", "Attach a file under the 'file' field.", 400);
  }

  const validation = validateUpload(file);
  if (!validation.ok) {
    return apiError(validation.code, validation.message, 400);
  }

  const documentId = crypto.randomUUID();
  const storagePath = buildStoragePath(user.id, documentId, file.name);

  const { error: uploadError } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    .upload(storagePath, await file.arrayBuffer(), {
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });
  if (uploadError) {
    return apiError("upload_failed", uploadError.message, 500);
  }

  const { data: inserted, error: insertError } = await supabase
    .from("documents")
    .insert({
      id: documentId,
      user_id: user.id,
      title: file.name,
      source_type: validation.sourceType,
      storage_path: storagePath,
      status: "processing",
    })
    .select("id, title, source_type, status, created_at")
    .single();

  if (insertError || !inserted) {
    await supabase.storage.from(DOCUMENTS_BUCKET).remove([storagePath]);
    return apiError(
      "document_create_failed",
      insertError?.message ?? "Failed to create the document record.",
      500
    );
  }

  const summary = toDocumentSummary(inserted as DocumentRow);

  after(async () => {
    const ingestResult = await scheduleIngestion({
      supabase,
      documentId,
      storagePath,
      sourceType: validation.sourceType,
    });

    if (!ingestResult.scheduled) {
      console.error("documents.ingest_schedule_failed", { documentId, reason: ingestResult.reason });
      await supabase.from("documents").update({ status: "failed" }).eq("id", documentId);
    }
  });

  return NextResponse.json({ document: summary }, { status: 201 });
}
