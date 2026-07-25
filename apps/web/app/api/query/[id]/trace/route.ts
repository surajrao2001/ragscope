import { NextResponse } from "next/server";
import type { PipelineEvent } from "@ragscope/shared-types";
import { getSessionUser } from "@/lib/auth/getSessionUser";
import { apiError } from "@/lib/auth/apiError";

export const dynamic = "force-dynamic";

/**
 * Thin stub for the scaffold branch. Real implementation replays a past
 * query's full `query_pipeline_events` trace for the inspector/sharing
 * view (see §6 and §8 of the blueprint), scoped by RLS to auth.uid().
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const user = await getSessionUser();
  if (!user) {
    return apiError("unauthorized", "Sign in to view a query trace.", 401);
  }

  const events: PipelineEvent[] = [];
  return NextResponse.json({ queryId: id, events });
}
