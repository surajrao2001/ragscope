"use client";

import { useEffect, useMemo } from "react";
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { PipelineStatus, WorkbenchStage } from "@ragscope/shared-types";
import { PIPELINE_STAGES, usePipelineStore, type StageState } from "@/lib/store/pipelineStore";
import { PipelineStageNode, type PipelineStageNodeData } from "./PipelineStageNode";
import { PipelineEdge, type PipelineEdgeData } from "./PipelineEdge";

const nodeTypes = { stage: PipelineStageNode };
const edgeTypes = { pipeline: PipelineEdge };

const stageMeta: Record<WorkbenchStage, { label: string; description: string; x: number }> = {
  embed: { label: "Embed", description: "Query embedded via text-embedding-3-small", x: 40 },
  retrieve: { label: "Retrieve", description: "pgvector cosine similarity, top-k=5", x: 320 },
  assemble_context: {
    label: "Assemble Context",
    description: "Chunks + citations packed into the prompt window",
    x: 600,
  },
  generate: { label: "Generate", description: "Streamed completion from gpt-4o-mini", x: 880 },
};

const CHAIN = ["start", ...PIPELINE_STAGES, "end"] as const;

function statusOf(id: string, stages: Record<WorkbenchStage, StageState>): PipelineStatus {
  if (id === "start") return "success";
  if (id === "end") return stages.generate.status === "success" ? "success" : "pending";
  return stages[id as WorkbenchStage].status;
}

function buildNodes(stages: Record<WorkbenchStage, StageState>): Node<PipelineStageNodeData>[] {
  return [
    {
      id: "start",
      type: "stage",
      position: { x: -200, y: 132 },
      draggable: false,
      data: { terminal: "start", label: "Query", stage: "embed", status: "success", description: "" },
    },
    ...PIPELINE_STAGES.map((stage) => ({
      id: stage,
      type: "stage",
      position: { x: stageMeta[stage].x, y: 90 },
      draggable: true,
      data: {
        stage,
        label: stageMeta[stage].label,
        description: stageMeta[stage].description,
        status: stages[stage].status,
        latencyMs: stages[stage].latencyMs,
      },
    })),
    {
      id: "end",
      type: "stage",
      position: { x: 1160, y: 132 },
      draggable: false,
      data: {
        terminal: "end",
        label: "Response",
        stage: "generate",
        status: stages.generate.status === "success" ? "success" : "pending",
        description: "",
      },
    },
  ];
}

function buildEdges(stages: Record<WorkbenchStage, StageState>): Edge<PipelineEdgeData>[] {
  const edges: Edge<PipelineEdgeData>[] = [];
  for (let i = 0; i < CHAIN.length - 1; i += 1) {
    const source = CHAIN[i]!;
    const target = CHAIN[i + 1]!;
    const targetStatus = statusOf(target, stages);
    edges.push({
      id: `e-${source}-${target}`,
      source,
      target,
      type: "pipeline",
      data: { active: targetStatus === "active", complete: targetStatus === "success" },
    });
  }
  return edges;
}

export function PipelineCanvas() {
  const stages = usePipelineStore((state) => state.stages);
  // Only used to seed the initial render; subsequent status changes flow
  // through the effect below via setNodes/setEdges, not by recomputing this.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initialNodes = useMemo(() => buildNodes(stages), []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initialEdges = useMemo(() => buildEdges(stages), []);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  useEffect(() => {
    setNodes((current) =>
      buildNodes(stages).map((next) => {
        const existing = current.find((node) => node.id === next.id);
        return existing ? { ...next, position: existing.position } : next;
      })
    );
    setEdges(buildEdges(stages));
  }, [stages, setNodes, setEdges]);

  return (
    <div className="relative h-full w-full bg-bg-canvas">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        fitViewOptions={{ padding: 0.3 }}
        minZoom={0.4}
        maxZoom={1.5}
        proOptions={{ hideAttribution: true }}
        colorMode="dark"
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="rgba(148, 163, 184, 0.22)" />
        <Controls
          showInteractive={false}
          className="!rounded-md !border !border-border-default !bg-bg-raised [&_button]:!border-border-subtle [&_button]:!bg-bg-raised [&_button]:!fill-text-secondary [&_button:hover]:!bg-white/10"
        />
      </ReactFlow>
    </div>
  );
}
