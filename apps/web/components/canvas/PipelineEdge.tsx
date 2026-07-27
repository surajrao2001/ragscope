import { BaseEdge, getSmoothStepPath, type EdgeProps } from "@xyflow/react";
import { cn } from "@/lib/utils/cn";

export interface PipelineEdgeData {
  active: boolean;
  complete: boolean;
  /** Set when the source or target stage of this edge failed (blueprint §21 — "show where it broke"). */
  error: boolean;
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

  const { active, complete, error } = (data ?? {
    active: false,
    complete: false,
    error: false,
  }) as PipelineEdgeData;

  return (
    <BaseEdge
      path={path}
      className={cn(
        error
          ? "pipeline-edge-error"
          : active
            ? "pipeline-edge-active"
            : complete
              ? "pipeline-edge-success"
              : "pipeline-edge-idle"
      )}
    />
  );
}
