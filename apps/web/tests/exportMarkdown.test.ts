/** @vitest-environment happy-dom */
import { describe, expect, it, vi, afterEach } from "vitest";
import {
  answerMarkdownFilename,
  copyMarkdown,
  downloadMarkdown,
} from "@/lib/markdown/exportMarkdown";

describe("exportMarkdown", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("copies markdown text to the clipboard", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", {
      clipboard: { writeText },
    });

    await copyMarkdown("## Hello\n\nworld");
    expect(writeText).toHaveBeenCalledWith("## Hello\n\nworld");
  });

  it("rejects empty copy payloads", async () => {
    await expect(copyMarkdown("   ")).rejects.toThrow(/nothing to copy/i);
  });

  it("creates a .md download via an object URL", () => {
    const click = vi.fn();
    const revoke = vi.fn();
    const createObjectURL = vi.fn(() => "blob:mock");
    vi.spyOn(URL, "createObjectURL").mockImplementation(createObjectURL);
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(revoke);
    vi.spyOn(document, "createElement").mockReturnValue({
      click,
      href: "",
      download: "",
    } as unknown as HTMLAnchorElement);

    downloadMarkdown("# Title", "answer");
    expect(createObjectURL).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith("blob:mock");
  });

  it("builds a filename that includes a query-id prefix", () => {
    expect(answerMarkdownFilename("abcdef12-3456-7890-abcd-ef1234567890")).toMatch(
      /^ragscope-answer-abcdef12-.*\.md$/
    );
  });
});
