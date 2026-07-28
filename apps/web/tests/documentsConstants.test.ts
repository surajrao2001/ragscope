import { describe, expect, it } from "vitest";
import {
  buildStoragePath,
  DOCUMENTS_BUCKET,
  INGEST_SIGNED_URL_TTL_SECONDS,
  sanitizeStorageFilename,
} from "@/lib/documents/constants";

describe("documents constants helpers", () => {
  it("exposes the storage bucket and signed-URL TTL used by ingest handoff", () => {
    expect(DOCUMENTS_BUCKET).toBe("documents");
    expect(INGEST_SIGNED_URL_TTL_SECONDS).toBe(300);
  });

  it.each([
    ["notes.pdf", "notes.pdf"],
    ["a#b?.txt", "a_b_.txt"],
    ["  weird name.md  ", "weird_name.md"],
    ["!!!", "___"],
    ["", "upload"],
  ])("sanitizeStorageFilename(%j) -> %j", (input, expected) => {
    expect(sanitizeStorageFilename(input)).toBe(expected);
  });

  it("buildStoragePath nests under userId/documentId/sanitized filename", () => {
    expect(buildStoragePath("user-1", "doc-9", "report#1.pdf")).toBe("user-1/doc-9/report_1.pdf");
  });
});
