import { NextResponse } from "next/server";
import type { PipelineEvent } from "@ragscope/shared-types";

/**
 * Thin stub for the scaffold branch. Real implementation replays a past
 * query's full `query_pipeline_events` trace for the inspector/sharing
 * view (see §6 and §8 of the blueprint).
 */
export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const events: PipelineEvent[] = [];
  return NextResponse.json({ queryId: params.id, events });
}
