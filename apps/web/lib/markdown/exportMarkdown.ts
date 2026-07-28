/** Copy plain markdown text to the clipboard. */
export async function copyMarkdown(markdown: string): Promise<void> {
  if (!markdown.trim()) {
    throw new Error("Nothing to copy");
  }
  await navigator.clipboard.writeText(markdown);
}

/** Trigger a browser download of `markdown` as a `.md` file. */
export function downloadMarkdown(markdown: string, filename: string): void {
  if (!markdown.trim()) {
    throw new Error("Nothing to download");
  }
  const safeName = filename.endsWith(".md") ? filename : `${filename}.md`;
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = safeName;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** Stable-ish filename from query id / timestamp for answer exports. */
export function answerMarkdownFilename(queryId: string | null): string {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  const id = queryId?.slice(0, 8) ?? "draft";
  return `ragscope-answer-${id}-${stamp}.md`;
}
