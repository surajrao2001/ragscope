import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { PipelineStatus, WorkbenchStage } from "@ragscope/shared-types";
import { cn } from "@/lib/utils/cn";

export interface PipelineStageNodeData {
  stage: WorkbenchStage;
  label: string;
  description: string;
  status: PipelineStatus;
  latencyMs?: number;
  terminal?: "start" | "end";
  [key: string]: unknown;
}

const statusRing: Record<PipelineStatus, string> = {
  pending: "border-border-default",
  active: "border-status-active shadow-[0_0_0_1px_rgba(47,210,238,0.5),0_0_28px_rgba(47,210,238,0.25)]",
  success: "border-status-success/60",
  error: "border-status-error shadow-[0_0_0_1px_rgba(242,89,107,0.5),0_0_20px_rgba(242,89,107,0.2)]",
};

const statusDot: Record<PipelineStatus, string> = {
  pending: "bg-text-muted",
  active: "bg-status-active",
  success: "bg-status-success",
  error: "bg-status-error",
};

const statusLabel: Record<PipelineStatus, string> = {
  pending: "pending",
  active: "active",
  success: "success",
  error: "error",
};

export function PipelineStageNode({ data }: NodeProps) {
  const { label, description, status, latencyMs, terminal } = data as PipelineStageNodeData;

  if (terminal) {
    return (
      <div
        className={cn(
          "flex w-40 flex-col items-center gap-1 rounded-full border px-4 py-2.5 text-center",
          "bg-bg-raised/90 backdrop-blur",
          status === "pending" ? "border-border-default" : "border-signal-500/50"
        )}
      >
        {terminal === "start" ? (
          <Handle type="source" position={Position.Right} className="!bg-signal-400" />
        ) : (
          <Handle type="target" position={Position.Left} className="!bg-signal-400" />
        )}
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">
          {label}
        </span>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "w-52 rounded-lg border bg-bg-raised/95 px-4 py-3 backdrop-blur transition-[box-shadow,border-color] duration-300",
        statusRing[status]
      )}
    >
      <Handle type="target" position={Position.Left} className="!bg-border-strong" />
      <Handle type="source" position={Position.Right} className="!bg-border-strong" />

      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">
          stage
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="relative flex h-1.5 w-1.5">
            {status === "active" ? (
              <span
                className={cn(
                  "absolute inline-flex h-full w-full animate-pulse-ring rounded-full opacity-70",
                  statusDot[status]
                )}
              />
            ) : null}
            <span className={cn("relative inline-flex h-1.5 w-1.5 rounded-full", statusDot[status])} />
          </span>
          <span className="font-mono text-[10px] uppercase tracking-wide text-text-muted">
            {statusLabel[status]}
          </span>
        </span>
      </div>

      <p className="mt-1.5 truncate text-sm font-semibold text-text-primary">{label}</p>
      <p className="mt-0.5 line-clamp-2 text-xs text-text-secondary">{description}</p>

      <div className="mt-2.5 flex items-center justify-between border-t border-border-subtle pt-2">
        <span className="font-mono text-[10px] text-text-muted">latency</span>
        <span className="font-mono text-xs text-text-secondary">
          {latencyMs != null ? `${latencyMs}ms` : "—"}
        </span>
      </div>
    </div>
  );
}
