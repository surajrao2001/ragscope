import { NextResponse } from "next/server";

/**
 * Thin stub for the scaffold branch. The real handler (feature/
 * sse-streaming) opens an SSE connection here, verifies the JWT + rate
 * limit, forwards the request to the FastAPI rag-engine, and relays
 * `pipeline.stage` / `pipeline.token` / `pipeline.done` / `pipeline.error`
 * events straight through to the browser. See §8 of the blueprint for the
 * event contract this will emit.
 */
export async function POST() {
  return NextResponse.json(
    { error: { code: "not_implemented", message: "SSE query relay lands on feature/sse-streaming." } },
    { status: 501 }
  );
}
