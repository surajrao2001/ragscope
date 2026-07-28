/** @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MarkdownContent } from "@/components/ui/MarkdownContent";

describe("MarkdownContent", () => {
  it("renders headings and external links with safe target/rel attributes", () => {
    render(
      <MarkdownContent>{"## Summary\n\nSee [docs](https://example.com) for details."}</MarkdownContent>
    );

    expect(screen.getByRole("heading", { level: 2, name: "Summary" })).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "docs" });
    expect(link).toHaveAttribute("href", "https://example.com");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noreferrer");
  });

  it("applies compact typography when requested", () => {
    const { container } = render(<MarkdownContent compact>{"hello"}</MarkdownContent>);
    expect(container.firstChild).toHaveClass("text-xs");
  });

  it("defaults to standard text size", () => {
    const { container } = render(<MarkdownContent>{"hello"}</MarkdownContent>);
    expect(container.firstChild).toHaveClass("text-sm");
  });
});
