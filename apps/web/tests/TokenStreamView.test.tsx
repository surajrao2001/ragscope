/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { TokenStreamView } from "@/components/stream/TokenStreamView";
import { usePipelineStore } from "@/lib/store/pipelineStore";

describe("TokenStreamView", () => {
  afterEach(() => {
    usePipelineStore.getState().reset();
  });

  it("shows an idle prompt before any query has run", () => {
    render(<TokenStreamView />);
    expect(screen.getByText(/awaiting query/i)).toBeInTheDocument();
  });

  it("renders streamed tokens as they arrive", () => {
    usePipelineStore.getState().setConnection("streaming");
    usePipelineStore.getState().appendToken("Hello ");
    usePipelineStore.getState().appendToken("world.");

    render(<TokenStreamView />);
    expect(screen.getByText(/hello world\./i)).toBeInTheDocument();
    expect(screen.getByText("streaming")).toBeInTheDocument();
  });

  it("renders markdown headings instead of raw ## markers", () => {
    usePipelineStore.getState().setConnection("done");
    usePipelineStore.getState().appendToken("## Summary\n\nAnswer with **bold**.");

    render(<TokenStreamView />);
    expect(screen.getByRole("heading", { level: 2, name: "Summary" })).toBeInTheDocument();
    expect(screen.getByText("bold")).toBeInTheDocument();
    expect(screen.queryByText(/## Summary/)).not.toBeInTheDocument();
  });

  it("enables copy/download once an answer exists and streaming has finished", () => {
    usePipelineStore.getState().setConnection("done");
    usePipelineStore.getState().appendToken("## Done");

    render(<TokenStreamView />);
    expect(screen.getByRole("button", { name: /copy answer as markdown/i })).toBeEnabled();
    expect(screen.getByRole("button", { name: /download answer as markdown/i })).toBeEnabled();
  });
});
