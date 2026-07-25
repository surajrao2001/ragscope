import { describe, expect, it } from "vitest";
import type { DocumentSummary } from "@ragscope/shared-types";
import { applyDocumentRealtimeEvent, type DocumentChangePayload } from "@/lib/documents/realtime";

function summary(overrides: Partial<DocumentSummary> = {}): DocumentSummary {
  return {
    id: "doc-1",
    title: "notes.pdf",
    sourceType: "pdf",
    status: "processing",
    chunkCount: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function insertPayload(row: Partial<DocumentChangePayload["new"]> = {}): DocumentChangePayload {
  return {
    schema: "public",
    table: "documents",
    commit_timestamp: "2026-01-01T00:00:00.000Z",
    errors: [],
    eventType: "INSERT",
    new: {
      id: "doc-2",
      title: "report.txt",
      source_type: "txt",
      status: "processing",
      created_at: "2026-01-02T00:00:00.000Z",
      ...row,
    },
    old: {},
  };
}

function updatePayload(row: Partial<DocumentChangePayload["new"]> = {}): DocumentChangePayload {
  return {
    schema: "public",
    table: "documents",
    commit_timestamp: "2026-01-01T00:00:05.000Z",
    errors: [],
    eventType: "UPDATE",
    new: {
      id: "doc-1",
      title: "notes.pdf",
      source_type: "pdf",
      status: "ready",
      created_at: "2026-01-01T00:00:00.000Z",
      ...row,
    },
    old: { id: "doc-1" },
  };
}

function deletePayload(id: string | undefined): DocumentChangePayload {
  return {
    schema: "public",
    table: "documents",
    commit_timestamp: "2026-01-01T00:00:10.000Z",
    errors: [],
    eventType: "DELETE",
    new: {},
    old: id ? { id } : {},
  };
}

describe("applyDocumentRealtimeEvent", () => {
  it("prepends a new row on INSERT with chunkCount defaulted to 0", () => {
    const result = applyDocumentRealtimeEvent([summary()], insertPayload());

    expect(result).toHaveLength(2);
    expect(result[0]).toEqual(
      summary({ id: "doc-2", title: "report.txt", sourceType: "txt", createdAt: "2026-01-02T00:00:00.000Z" })
    );
  });

  it("updates an existing row's status on UPDATE while preserving chunkCount", () => {
    const current = [summary({ chunkCount: 4 })];

    const result = applyDocumentRealtimeEvent(current, updatePayload());

    expect(result).toEqual([summary({ status: "ready", chunkCount: 4 })]);
  });

  it("ignores an UPDATE for a row the cache hasn't seen yet", () => {
    const current = [summary()];

    const result = applyDocumentRealtimeEvent(current, updatePayload({ id: "doc-unknown" }));

    expect(result).toEqual(current);
  });

  it("removes the matching row on DELETE", () => {
    const current = [summary(), summary({ id: "doc-2" })];

    const result = applyDocumentRealtimeEvent(current, deletePayload("doc-1"));

    expect(result).toEqual([summary({ id: "doc-2" })]);
  });

  it("is a no-op when a DELETE payload has no identifiable row", () => {
    const current = [summary()];

    const result = applyDocumentRealtimeEvent(current, deletePayload(undefined));

    expect(result).toEqual(current);
  });
});
