import { getSessionUser } from "@/lib/auth/getSessionUser";
import { apiError } from "@/lib/auth/apiError";

export const dynamic = "force-dynamic";

/**
 * Thin stub for the scaffold branch. The real handler (feature/
 * sse-streaming) opens an SSE connection here, checks the rate limit,
 * forwards the request to the FastAPI rag-engine, and relays
 * `pipeline.stage` / `pipeline.token` / `pipeline.done` / `pipeline.error`
 * events straight through to the browser. See §8 of the blueprint for the
 * event contract this will emit. Session verification (this branch's
 * scope) is wired now so the relay only ever runs for signed-in users.
 */
export async function POST() {
  const user = await getSessionUser();
  if (!user) {
    return apiError("unauthorized", "Sign in to run a query.", 401);
  }

  return apiError("not_implemented", "SSE query relay lands on feature/sse-streaming.", 501);
}
