import { describe, expect, it } from "vitest";
import { buildLoginRedirectPath, isProtectedPath } from "@/lib/auth/protectedRoutes";

describe("isProtectedPath", () => {
  it("protects the documents dashboard route and its children", () => {
    expect(isProtectedPath("/documents")).toBe(true);
    expect(isProtectedPath("/documents/abc-123")).toBe(true);
  });

  it("protects the workbench route and its children", () => {
    expect(isProtectedPath("/workbench")).toBe(true);
    expect(isProtectedPath("/workbench/demo-query")).toBe(true);
  });

  it("does not protect public routes", () => {
    expect(isProtectedPath("/")).toBe(false);
    expect(isProtectedPath("/login")).toBe(false);
  });

  it("does not treat unrelated routes sharing a prefix as protected", () => {
    expect(isProtectedPath("/documents-archive")).toBe(false);
    expect(isProtectedPath("/workbenches")).toBe(false);
  });

  it("does not protect API routes (they return their own 401 JSON)", () => {
    expect(isProtectedPath("/api/documents")).toBe(false);
    expect(isProtectedPath("/api/query")).toBe(false);
  });
});

describe("buildLoginRedirectPath", () => {
  it("preserves the original path and query string as the next param", () => {
    const redirect = buildLoginRedirectPath("/documents/abc-123", "?tab=chunks");
    const url = new URL(redirect, "http://localhost");
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("next")).toBe("/documents/abc-123?tab=chunks");
  });

  it("works with no query string", () => {
    const redirect = buildLoginRedirectPath("/workbench/demo-query", "");
    const url = new URL(redirect, "http://localhost");
    expect(url.searchParams.get("next")).toBe("/workbench/demo-query");
  });
});
