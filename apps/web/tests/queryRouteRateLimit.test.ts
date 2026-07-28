import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/getSessionUser", () => ({
  getSessionUser: vi.fn(),
}));

vi.mock("@/lib/rate-limit", async () => {
  const actual = await vi.importActual<typeof import("@/lib/rate-limit")>("@/lib/rate-limit");
  return {
    ...actual,
    checkRateLimit: vi.fn(),
  };
});

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

import { getSessionUser } from "@/lib/auth/getSessionUser";
import { checkRateLimit } from "@/lib/rate-limit";
import { POST } from "@/app/api/query/route";

describe("POST /api/query rate limiting", () => {
  beforeEach(() => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "user-1" } as Awaited<
      ReturnType<typeof getSessionUser>
    >);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 429 ApiError with Retry-After when limited", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({
      allowed: false,
      retryAfterSeconds: 17,
    });

    const response = await POST(
      new Request("http://localhost/api/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "hello" }),
      })
    );

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("17");
    await expect(response.json()).resolves.toEqual({
      error: {
        code: "rate_limit_exceeded",
        message: "Too many requests. Please wait and try again.",
      },
    });
    expect(checkRateLimit).toHaveBeenCalledWith("query", "user:user-1");
  });
});
