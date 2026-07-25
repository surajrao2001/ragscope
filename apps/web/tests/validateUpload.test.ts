import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES } from "@ragscope/shared-types";
import { validateUpload } from "@/lib/documents/validateUpload";

describe("validateUpload", () => {
  it.each(["pdf", "txt", "md", "PDF", "MD"])("accepts a .%s file within the size limit", (extension) => {
    const result = validateUpload({ name: `notes.${extension}`, size: 1024 });

    expect(result.ok).toBe(true);
    expect(result.ok && result.sourceType).toBe(extension.toLowerCase());
  });

  it("rejects an unsupported extension", () => {
    const result = validateUpload({ name: "archive.zip", size: 1024 });

    expect(result).toEqual({
      ok: false,
      code: "unsupported_file_type",
      message: expect.stringContaining("Unsupported file type"),
    });
  });

  it("rejects a file with no extension", () => {
    const result = validateUpload({ name: "README", size: 1024 });

    expect(result.ok).toBe(false);
    expect(!result.ok && result.code).toBe("unsupported_file_type");
  });

  it("rejects an empty file", () => {
    const result = validateUpload({ name: "notes.txt", size: 0 });

    expect(result).toEqual({ ok: false, code: "empty_file", message: "File is empty." });
  });

  it("rejects a file over the size limit", () => {
    const result = validateUpload({ name: "notes.pdf", size: MAX_UPLOAD_BYTES + 1 });

    expect(result.ok).toBe(false);
    expect(!result.ok && result.code).toBe("file_too_large");
  });

  it("accepts a file exactly at the size limit", () => {
    const result = validateUpload({ name: "notes.pdf", size: MAX_UPLOAD_BYTES });

    expect(result.ok).toBe(true);
  });
});
