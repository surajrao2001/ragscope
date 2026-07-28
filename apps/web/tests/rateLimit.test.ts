import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetRateLimitStateForTests,
  checkRateLimit,
  hasUpstashEnv,
  rateLimitExceededResponse,
  resolveRateLimitIdentifier,
} from "@/lib/rate-limit";

describe("hasUpstashEnv", () => {
  it("is false when either REST credential is missing", () => {
    expect(hasUpstashEnv({})).toBe(false);
    expect(hasUpstashEnv({ UPSTASH_REDIS_REST_URL: "https://x.upstash.io" })).toBe(false);
    expect(hasUpstashEnv({ UPSTASH_REDIS_REST_TOKEN: "tok" })).toBe(false);
  });

  it("is true when both REST credentials are set", () => {
    expect(
      hasUpstashEnv({
        UPSTASH_REDIS_REST_URL: "https://x.upstash.io",
        UPSTASH_REDIS_REST_TOKEN: "tok",
      })
    ).toBe(true);
  });
});

describe("resolveRateLimitIdentifier", () => {
  it("prefers the authenticated user id", () => {
    const request = new Request("http://localhost/api/query", {
      headers: { "x-forwarded-for": "1.2.3.4" },
    });
    expect(resolveRateLimitIdentifier("user-abc", request)).toBe("user:user-abc");
  });

  it("falls back to the first x-forwarded-for hop", () => {
    const request = new Request("http://localhost/api/query", {
      headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" },
    });
    expect(resolveRateLimitIdentifier(null, request)).toBe("ip:1.2.3.4");
  });

  it("falls back to x-real-ip then unknown", () => {
    expect(
      resolveRateLimitIdentifier(
        undefined,
        new Request("http://localhost/api/query", { headers: { "x-real-ip": "9.9.9.9" } })
      )
    ).toBe("ip:9.9.9.9");
    expect(resolveRateLimitIdentifier(undefined, new Request("http://localhost/api/query"))).toBe(
      "ip:unknown"
    );
  });
});

describe("checkRateLimit", () => {
  beforeEach(() => {
    __resetRateLimitStateForTests();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    __resetRateLimitStateForTests();
    delete process.env.RATE_LIMIT_DISABLED;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  it("fails open (allows) when no limitFn is available", async () => {
    const result = await checkRateLimit("query", "user:1", { limitFn: null });
    expect(result).toEqual({ allowed: true });
  });

  it("allows when the limiter reports success", async () => {
    const limitFn = vi.fn().mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
    const result = await checkRateLimit("query", "user:1", { limitFn });
    expect(result).toEqual({ allowed: true });
    expect(limitFn).toHaveBeenCalledWith("user:1");
  });

  it("denies with retryAfterSeconds when the limiter reports failure", async () => {
    const reset = Date.now() + 12_500;
    const limitFn = vi.fn().mockResolvedValue({ success: false, reset });
    const result = await checkRateLimit("query", "user:1", { limitFn });
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.retryAfterSeconds).toBeGreaterThanOrEqual(12);
      expect(result.retryAfterSeconds).toBeLessThanOrEqual(13);
    }
  });

  it("fails open when the limiter throws", async () => {
    const limitFn = vi.fn().mockRejectedValue(new Error("redis down"));
    const result = await checkRateLimit("documents", "user:1", { limitFn });
    expect(result).toEqual({ allowed: true });
  });
});

describe("rateLimitExceededResponse", () => {
  it("returns ApiError 429 with Retry-After when provided", async () => {
    const response = rateLimitExceededResponse(42);
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("42");
    await expect(response.json()).resolves.toEqual({
      error: {
        code: "rate_limit_exceeded",
        message: "Too many requests. Please wait and try again.",
      },
    });
  });

  it("omits Retry-After when null", async () => {
    const response = rateLimitExceededResponse(null);
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBeNull();
  });
});
