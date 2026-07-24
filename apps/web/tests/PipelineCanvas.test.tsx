import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { PipelineCanvas } from "@/components/canvas/PipelineCanvas";
import { usePipelineStore } from "@/lib/store/pipelineStore";

describe("PipelineCanvas", () => {
  afterEach(() => {
    usePipelineStore.getState().reset();
  });

  it("renders all four pipeline stage nodes", () => {
    render(<PipelineCanvas />);

    expect(screen.getByText("Embed")).toBeInTheDocument();
    expect(screen.getByText("Retrieve")).toBeInTheDocument();
    expect(screen.getByText("Assemble Context")).toBeInTheDocument();
    expect(screen.getByText("Generate")).toBeInTheDocument();
  });
});
