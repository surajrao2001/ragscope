/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import * as React from "react";
import { PipelineCanvas } from "@/components/canvas/PipelineCanvas";
import { usePipelineStore } from "@/lib/store/pipelineStore";

/**
 * The real `@xyflow/react` mounts a full canvas (d3 zoom/drag, ResizeObserver
 * loops, internal store) that previously OOM'd this suite under jsdom on
 * low-RAM Windows hosts (see `fix(web): stabilize vitest on low-RAM hosts`).
 * This mock keeps `PipelineCanvas`'s own composition (node/edge building,
 * store wiring) under test while replacing React Flow's runtime with a
 * lightweight component that just renders each node via its `nodeTypes`
 * component, which is all a DOM-level smoke test needs. `vi.mock` calls are
 * hoisted above the imports above by Vitest, so this still intercepts
 * `PipelineCanvas`'s own `@xyflow/react` import.
 */
vi.mock("@xyflow/react", () => {
  function ReactFlow({ nodes, nodeTypes, children }: any) {
    return React.createElement(
      "div",
      { "data-testid": "react-flow-mock" },
      nodes.map((node: any) => {
        const NodeComponent = nodeTypes?.[node.type];
        return NodeComponent
          ? React.createElement(NodeComponent, { key: node.id, id: node.id, data: node.data })
          : null;
      }),
      children
    );
  }

  function useGraphState(initial: any) {
    const [state, setState] = React.useState(initial);
    const onChange = () => {};
    return [state, setState, onChange];
  }

  return {
    ReactFlow,
    Background: () => null,
    BackgroundVariant: { Dots: "dots" },
    Controls: () => null,
    Handle: () => null,
    Position: { Left: "left", Right: "right", Top: "top", Bottom: "bottom" },
    BaseEdge: () => null,
    getSmoothStepPath: () => ["M0,0"],
    useNodesState: useGraphState,
    useEdgesState: useGraphState,
  };
});

describe("PipelineCanvas", () => {
  afterEach(() => {
    usePipelineStore.getState().reset();
  });

  it("renders all four pipeline stage labels", () => {
    render(<PipelineCanvas />);

    expect(screen.getByText("Embed")).toBeInTheDocument();
    expect(screen.getByText("Retrieve")).toBeInTheDocument();
    expect(screen.getByText("Assemble Context")).toBeInTheDocument();
    expect(screen.getByText("Generate")).toBeInTheDocument();
  });

  it("reflects a live retrieve success with its retrieved chunk count", () => {
    usePipelineStore.getState().setStage("embed", "success", 40);
    usePipelineStore.getState().setStage("retrieve", "success", 120);
    usePipelineStore.getState().setChunks([
      { chunk_id: "c1", document_id: "d1", chunk_index: 0, content: "hello", score: 0.9 },
      { chunk_id: "c2", document_id: "d1", chunk_index: 1, content: "world", score: 0.8 },
    ]);

    render(<PipelineCanvas />);

    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("120ms")).toBeInTheDocument();
  });

  it("shows the low-confidence callout on the assemble_context node", () => {
    usePipelineStore.getState().setStage("assemble_context", "success", 8, true);

    render(<PipelineCanvas />);

    expect(screen.getByText(/low confidence/i)).toBeInTheDocument();
  });

  it("surfaces the failing stage's error message when a run breaks", () => {
    usePipelineStore.getState().setError("retrieve", "pgvector connection refused");

    render(<PipelineCanvas />);

    expect(screen.getByText("pgvector connection refused")).toBeInTheDocument();
  });
});
