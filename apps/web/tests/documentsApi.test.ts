import { afterEach, describe, expect, it, vi } from "vitest";
import { deleteDocument, fetchDocuments, uploadDocument } from "@/lib/documents/api";

const summary = {
  id: "doc-1",
  title: "notes.txt",
  sourceType: "txt" as const,
  status: "processing" as const,
  chunkCount: 0,
  createdAt: "2026-01-01T00:00:00.000Z",
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("documents api client", () => {
  it("fetchDocuments returns the documents array on success", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ documents: [summary] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
    );

    await expect(fetchDocuments()).resolves.toEqual([summary]);
    expect(fetch).toHaveBeenCalledWith("/api/documents");
  });

  it("uploadDocument posts FormData and returns the created document", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ document: summary }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        })
      )
    );

    const file = new File(["hello"], "notes.txt", { type: "text/plain" });
    await expect(uploadDocument(file)).resolves.toEqual(summary);

    expect(fetch).toHaveBeenCalledWith("/api/documents", {
      method: "POST",
      body: expect.any(FormData),
    });
  });

  it("deleteDocument resolves when the DELETE succeeds", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));

    await expect(deleteDocument("doc-1")).resolves.toBeUndefined();
    expect(fetch).toHaveBeenCalledWith("/api/documents/doc-1", { method: "DELETE" });
  });

  it("throws the API error message when the body is a typed ApiError", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { code: "unauthorized", message: "Sign in required." } }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        })
      )
    );

    await expect(fetchDocuments()).rejects.toThrow("Sign in required.");
  });

  it("falls back to a status message when the error body is not JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("plain failure", { status: 502 }))
    );

    await expect(deleteDocument("doc-1")).rejects.toThrow("Request failed with status 502");
  });
});
