import { BaseEdge, getSmoothStepPath, type EdgeProps } from "@xyflow/react";
import { cn } from "@/lib/utils/cn";

export interface PipelineEdgeData {
  active: boolean;
  complete: boolean;
  [key: string]: unknown;
}

export function PipelineEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps) {
  const [path] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 12,
  });

  const { active, complete } = (data ?? { active: false, complete: false }) as PipelineEdgeData;

  return (
    <BaseEdge
      path={path}
      className={cn(
        active ? "pipeline-edge-active" : complete ? "pipeline-edge-success" : "pipeline-edge-idle"
      )}
    />
  );
}
