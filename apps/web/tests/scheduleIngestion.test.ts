import { afterEach, describe, expect, it, vi } from "vitest";
import { scheduleIngestion } from "@/lib/documents/ingest";

function makeSupabase(overrides: {
  signedUrl?: string | null;
  signError?: { message: string } | null;
  accessToken?: string | null;
} = {}) {
  const {
    signedUrl = "https://signed.example/file",
    signError = null,
    accessToken = "jwt-token",
  } = overrides;

  return {
    storage: {
      from: vi.fn().mockReturnValue({
        createSignedUrl: vi.fn().mockResolvedValue({
          data: signedUrl ? { signedUrl } : null,
          error: signError,
        }),
      }),
    },
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: { session: accessToken ? { access_token: accessToken } : null },
      }),
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.RAG_ENGINE_URL;
});

describe("scheduleIngestion", () => {
  it("returns scheduled:false when RAG_ENGINE_URL is unset", async () => {
    const result = await scheduleIngestion({
      supabase: makeSupabase() as never,
      documentId: "doc-1",
      storagePath: "user/doc/file.txt",
      sourceType: "txt",
    });

    expect(result).toEqual({
      scheduled: false,
      reason: "RAG_ENGINE_URL is not configured",
    });
  });

  it("returns scheduled:false when signed URL creation fails", async () => {
    process.env.RAG_ENGINE_URL = "http://localhost:8000";

    const result = await scheduleIngestion({
      supabase: makeSupabase({ signedUrl: null, signError: { message: "sign failed" } }) as never,
      documentId: "doc-1",
      storagePath: "user/doc/file.txt",
      sourceType: "txt",
    });

    expect(result).toEqual({ scheduled: false, reason: "sign failed" });
  });

  it("returns scheduled:false when there is no session access token", async () => {
    process.env.RAG_ENGINE_URL = "http://localhost:8000";

    const result = await scheduleIngestion({
      supabase: makeSupabase({ accessToken: null }) as never,
      documentId: "doc-1",
      storagePath: "user/doc/file.txt",
      sourceType: "txt",
    });

    expect(result).toEqual({
      scheduled: false,
      reason: "No active session to authenticate the ingest request",
    });
  });

  it("POSTs the ingest payload with the bearer token and returns scheduled:true", async () => {
    process.env.RAG_ENGINE_URL = "http://localhost:8000";
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await scheduleIngestion({
      supabase: makeSupabase() as never,
      documentId: "doc-1",
      storagePath: "user/doc/file.txt",
      sourceType: "pdf",
    });

    expect(result).toEqual({ scheduled: true });
    expect(fetchMock).toHaveBeenCalledWith("http://localhost:8000/api/ingest", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer jwt-token",
      },
      body: JSON.stringify({
        document_id: "doc-1",
        source_type: "pdf",
        file_url: "https://signed.example/file",
      }),
    });
  });

  it("returns scheduled:false when rag-engine responds non-OK", async () => {
    process.env.RAG_ENGINE_URL = "http://localhost:8000";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 502 })));

    const result = await scheduleIngestion({
      supabase: makeSupabase() as never,
      documentId: "doc-1",
      storagePath: "user/doc/file.txt",
      sourceType: "txt",
    });

    expect(result).toEqual({
      scheduled: false,
      reason: "rag-engine responded with 502",
    });
  });

  it("returns scheduled:false when the rag-engine request throws", async () => {
    process.env.RAG_ENGINE_URL = "http://localhost:8000";
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));

    const result = await scheduleIngestion({
      supabase: makeSupabase() as never,
      documentId: "doc-1",
      storagePath: "user/doc/file.txt",
      sourceType: "txt",
    });

    expect(result).toEqual({ scheduled: false, reason: "network down" });
  });
});
