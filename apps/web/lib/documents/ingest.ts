import type { SupabaseClient } from "@supabase/supabase-js";
import type { UploadableSourceType } from "@ragscope/shared-types";
import { DOCUMENTS_BUCKET, INGEST_SIGNED_URL_TTL_SECONDS } from "./constants";

interface ScheduleIngestionParams {
  supabase: SupabaseClient;
  documentId: string;
  storagePath: string;
  sourceType: UploadableSourceType;
}

export type ScheduleIngestionResult = { scheduled: true } | { scheduled: false; reason: string };

/**
 * Hands the uploaded file off to the FastAPI rag-engine for chunking +
 * embedding (blueprint §10). The engine acknowledges immediately and does
 * the heavy work in a `BackgroundTask` (no queue at MVP scope), so it only
 * needs a short-lived signed URL to fetch the file itself rather than
 * having the BFF buffer/re-upload the file bytes a second time.
 *
 * The caller's JWT is forwarded as a bearer token so FastAPI can verify it
 * independently (blueprint §9 — defense in depth, not trusting the BFF
 * blindly).
 */
export async function scheduleIngestion({
  supabase,
  documentId,
  storagePath,
  sourceType,
}: ScheduleIngestionParams): Promise<ScheduleIngestionResult> {
  const ragEngineUrl = process.env.RAG_ENGINE_URL;
  if (!ragEngineUrl) {
    return { scheduled: false, reason: "RAG_ENGINE_URL is not configured" };
  }

  const { data: signed, error: signError } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    .createSignedUrl(storagePath, INGEST_SIGNED_URL_TTL_SECONDS);
  if (signError || !signed) {
    return { scheduled: false, reason: signError?.message ?? "Failed to create a signed download URL" };
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const accessToken = session?.access_token;
  if (!accessToken) {
    return { scheduled: false, reason: "No active session to authenticate the ingest request" };
  }

  try {
    const response = await fetch(`${ragEngineUrl}/api/ingest`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        document_id: documentId,
        source_type: sourceType,
        file_url: signed.signedUrl,
      }),
    });

    if (!response.ok) {
      return { scheduled: false, reason: `rag-engine responded with ${response.status}` };
    }
    return { scheduled: true };
  } catch (error) {
    return {
      scheduled: false,
      reason: error instanceof Error ? error.message : "rag-engine request failed",
    };
  }
}
