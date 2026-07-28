import { describe, expect, it } from "vitest";
import { apiError } from "@/lib/auth/apiError";

describe("apiError", () => {
  it("returns the BFF { error: { code, message } } shape with the given status", async () => {
    const response = apiError("unauthorized", "Sign in required.", 401);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: { code: "unauthorized", message: "Sign in required." },
    });
  });

  it("forwards optional response headers", async () => {
    const response = apiError("rate_limited", "Too many requests.", 429, {
      headers: { "Retry-After": "60" },
    });

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(await response.json()).toEqual({
      error: { code: "rate_limited", message: "Too many requests." },
    });
  });
});
