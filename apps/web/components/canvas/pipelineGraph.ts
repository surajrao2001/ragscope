import type { Node, Edge } from "@xyflow/react";
import type { PipelineStatus, WorkbenchStage } from "@ragscope/shared-types";
import { PIPELINE_STAGES, type ConnectionState, type StageState } from "@/lib/store/pipelineStore";
import type { PipelineStageNodeData } from "./PipelineStageNode";
import type { PipelineEdgeData } from "./PipelineEdge";

export const stageMeta: Record<WorkbenchStage, { label: string; description: string; x: number }> = {
  embed: { label: "Embed", description: "Query embedded via text-embedding-3-small", x: 40 },
  retrieve: { label: "Retrieve", description: "pgvector cosine similarity, top-k=5", x: 320 },
  assemble_context: {
    label: "Assemble Context",
    description: "Chunks + citations packed into the prompt window",
    x: 600,
  },
  generate: { label: "Generate", description: "Streamed completion from gpt-4o-mini", x: 880 },
};

export const CHAIN = ["start", ...PIPELINE_STAGES, "end"] as const;
export type ChainNodeId = (typeof CHAIN)[number];

/**
 * The `generate` stage's own status covers the happy path and the case
 * where generation itself fails. Everything else that can go wrong
 * upstream (embed/retrieve/assemble_context erroring, or the SSE
 * connection dropping before `generate` ever starts) leaves `generate`
 * stuck at "pending" forever, so the "end" terminal falls back to the
 * store's overall `connection` state to still render red instead of
 * sitting at "pending" indefinitely (blueprint §21 — "show where it broke").
 */
export function terminalStatus(
  stages: Record<WorkbenchStage, StageState>,
  connection: ConnectionState
): PipelineStatus {
  if (stages.generate.status === "success") return "success";
  if (stages.generate.status === "error" || connection === "error") return "error";
  return "pending";
}

export function statusOf(
  id: ChainNodeId,
  stages: Record<WorkbenchStage, StageState>,
  connection: ConnectionState
): PipelineStatus {
  if (id === "start") return "success";
  if (id === "end") return terminalStatus(stages, connection);
  return stages[id].status;
}

export function buildNodes(
  stages: Record<WorkbenchStage, StageState>,
  connection: ConnectionState,
  chunkCount: number,
  errorMessage: string | null
): Node<PipelineStageNodeData>[] {
  return [
    {
      id: "start",
      type: "stage",
      position: { x: -200, y: 132 },
      draggable: false,
      data: { terminal: "start", label: "Query", stage: "embed", status: "success", description: "" },
    },
    ...PIPELINE_STAGES.map((stage) => {
      const stageState = stages[stage];
      const isErrored = stageState.status === "error";
      return {
        id: stage,
        type: "stage",
        position: { x: stageMeta[stage].x, y: 90 },
        draggable: true,
        data: {
          stage,
          label: stageMeta[stage].label,
          description: isErrored && errorMessage ? errorMessage : stageMeta[stage].description,
          status: stageState.status,
          latencyMs: stageState.latencyMs,
          chunkCount: stage === "retrieve" && stageState.status === "success" ? chunkCount : undefined,
          lowConfidence: stage === "assemble_context" ? stageState.lowConfidence : undefined,
        },
      };
    }),
    {
      id: "end",
      type: "stage",
      position: { x: 1160, y: 132 },
      draggable: false,
      data: {
        terminal: "end",
        label: "Response",
        stage: "generate",
        status: terminalStatus(stages, connection),
        description: "",
      },
    },
  ];
}

/**
 * An edge is flagged `error` when either endpoint failed, so a run that
 * dies mid-pipeline paints red on both the edge leading into the failing
 * stage and the edge leading out of it — bracketing exactly where it
 * broke — while untouched downstream edges stay in their idle state
 * rather than falsely reading as "in progress" or "complete".
 */
export function buildEdges(
  stages: Record<WorkbenchStage, StageState>,
  connection: ConnectionState
): Edge<PipelineEdgeData>[] {
  const edges: Edge<PipelineEdgeData>[] = [];
  for (let i = 0; i < CHAIN.length - 1; i += 1) {
    const source = CHAIN[i]!;
    const target = CHAIN[i + 1]!;
    const sourceStatus = statusOf(source, stages, connection);
    const targetStatus = statusOf(target, stages, connection);
    const error = sourceStatus === "error" || targetStatus === "error";
    edges.push({
      id: `e-${source}-${target}`,
      source,
      target,
      type: "pipeline",
      data: {
        active: !error && targetStatus === "active",
        complete: !error && targetStatus === "success",
        error,
      },
    });
  }
  return edges;
}
