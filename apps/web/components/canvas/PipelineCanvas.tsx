"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  useNodesState,
  useEdgesState,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { usePipelineStore, type ConnectionState } from "@/lib/store/pipelineStore";
import { PipelineStageNode } from "./PipelineStageNode";
import { PipelineEdge } from "./PipelineEdge";
import { buildNodes, buildEdges } from "./pipelineGraph";

const nodeTypes = { stage: PipelineStageNode };
const edgeTypes = { pipeline: PipelineEdge };

function isLiveConnection(connection: ConnectionState): boolean {
  return connection === "connecting" || connection === "streaming";
}

export function PipelineCanvas() {
  const stages = usePipelineStore((state) => state.stages);
  const connection = usePipelineStore((state) => state.connection);
  const chunks = usePipelineStore((state) => state.chunks);
  const errorMessage = usePipelineStore((state) => state.errorMessage);

  // Only used to seed the initial render; subsequent status changes flow
  // through the effect below via setNodes/setEdges, not by recomputing this.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initialNodes = useMemo(() => buildNodes(stages, connection, chunks.length, errorMessage), []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initialEdges = useMemo(() => buildEdges(stages, connection), []);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  useEffect(() => {
    setNodes((current) =>
      buildNodes(stages, connection, chunks.length, errorMessage).map((next) => {
        const existing = current.find((node) => node.id === next.id);
        return existing ? { ...next, position: existing.position } : next;
      })
    );
    setEdges(buildEdges(stages, connection));
  }, [stages, connection, chunks, errorMessage, setNodes, setEdges]);

  // Remounting `<ReactFlow>` re-triggers its mount-time `fitView`, so a
  // fresh run (reset() -> "connecting") recenters the viewport even if the
  // user had panned/zoomed away during a previous run — a "soft recenter"
  // rather than an imperative instance API, so it stays test-friendly with
  // a mocked `@xyflow/react`.
  const [runId, setRunId] = useState(0);
  const wasLiveRef = useRef(isLiveConnection(connection));
  useEffect(() => {
    const isLive = isLiveConnection(connection);
    if (isLive && !wasLiveRef.current) {
      setRunId((id) => id + 1);
    }
    wasLiveRef.current = isLive;
  }, [connection]);

  return (
    <div className="relative h-full w-full bg-bg-canvas">
      <ReactFlow
        key={runId}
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
