import { getSessionUser } from "@/lib/auth/getSessionUser";
import { apiError } from "@/lib/auth/apiError";
import {
  checkRateLimit,
  rateLimitExceededResponse,
  resolveRateLimitIdentifier,
} from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { SupabaseEnvError } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

interface QueryRequestBody {
  prompt?: unknown;
  document_id?: unknown;
}

/**
 * Opens the SSE relay for a single RAG query (blueprint §5, §8, §9): auth
 * checked here, the caller's JWT forwarded to FastAPI so it can verify the
 * session independently (defense in depth, §9), and the upstream
 * `text/event-stream` body piped straight through to the browser without
 * buffering the full generation — `runPipelineStream.ts` is the browser
 * side that parses these frames back out (a plain `EventSource` can't POST
 * a JSON body, so this has to be a hand-rolled relay either way).
 *
 * Rate limit (blueprint §16): sliding window 20/min per user after auth,
 * before any upstream/LLM work.
 */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return apiError("unauthorized", "Sign in to run a query.", 401);
  }

  const rate = await checkRateLimit("query", resolveRateLimitIdentifier(user.id, request));
  if (!rate.allowed) {
    return rateLimitExceededResponse(rate.retryAfterSeconds);
  }

  let body: QueryRequestBody;
  try {
    body = (await request.json()) as QueryRequestBody;
  } catch {
    return apiError("invalid_body", "Expected a JSON body with a 'prompt' field.", 400);
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) {
    return apiError("invalid_prompt", "prompt must not be empty.", 400);
  }

  const documentId =
    typeof body.document_id === "string" && body.document_id.length > 0 ? body.document_id : null;

  const ragEngineUrl = process.env.RAG_ENGINE_URL;
  if (!ragEngineUrl) {
    return apiError("rag_engine_not_configured", "RAG_ENGINE_URL is not configured.", 503);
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

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const accessToken = session?.access_token;
  if (!accessToken) {
    return apiError("unauthorized", "Sign in to run a query.", 401);
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${ragEngineUrl}/api/query`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ prompt, document_id: documentId }),
    });
  } catch (error) {
    return apiError(
      "rag_engine_unreachable",
      error instanceof Error ? error.message : "Failed to reach the rag-engine.",
      502
    );
  }

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => "");
    return apiError(
      "rag_engine_error",
      detail || `rag-engine responded with ${upstream.status}`,
      upstream.status >= 400 ? upstream.status : 502
    );
  }

  // Best-effort persistence of the query row (blueprint §6): the FastAPI
  // orchestrator generates its own `query_id` internally and doesn't
  // accept a client-supplied one (see `services/rag-engine/app/main.py`),
  // so this row isn't yet joinable to the upstream trace by id -- wiring
  // that alignment (and `query_pipeline_events` persistence) is left for a
  // follow-up so the stream itself isn't held up waiting on a DB round
  // trip before the first byte relays through.
  void supabase
    .from("queries")
    .insert({ user_id: user.id, document_id: documentId, prompt })
    .then(({ error }) => {
      if (error) {
        console.error("query.persist_failed", error.message);
      }
    });

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
