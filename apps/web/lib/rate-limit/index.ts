import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { apiError } from "@/lib/auth/apiError";

/**
 * Sliding-window limits (blueprint §16 / §8):
 * - POST /api/query     → 20 requests / 1 minute per user (or IP)
 * - POST /api/documents → 30 requests / 1 minute per user (or IP)
 *
 * Protects the Gemini/OpenAI cost surface. Local demos without Upstash REST
 * credentials fail open (allow) so missing Redis never blocks development.
 */
export const QUERY_LIMIT = { requests: 20, window: "1 m" } as const;
export const DOCUMENTS_LIMIT = { requests: 30, window: "1 m" } as const;

export type RateLimitBucket = "query" | "documents";

export type RateLimitCheck =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number | null };

type LimitFn = (identifier: string) => Promise<{
  success: boolean;
  reset: number;
}>;

let warnedFailOpen = false;
let queryLimitFn: LimitFn | null | undefined;
let documentsLimitFn: LimitFn | null | undefined;

function isRateLimitDisabled(): boolean {
  return process.env.RATE_LIMIT_DISABLED === "true";
}

function hasUpstashEnv(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.UPSTASH_REDIS_REST_URL?.trim() && env.UPSTASH_REDIS_REST_TOKEN?.trim());
}

function warnFailOpen(reason: string): void {
  if (warnedFailOpen) return;
  warnedFailOpen = true;
  console.warn(`[rate-limit] ${reason} — failing open (allowing request).`);
}

function createLimiter(requests: number, window: `${number} ${"s" | "m" | "h" | "d"}`, prefix: string): LimitFn | null {
  if (isRateLimitDisabled()) {
    warnFailOpen("RATE_LIMIT_DISABLED=true");
    return null;
  }
  if (!hasUpstashEnv()) {
    warnFailOpen(
      "UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN unset (docker-compose Redis is TCP-only; Upstash needs REST)"
    );
    return null;
  }

  const redis = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL!,
    token: process.env.UPSTASH_REDIS_REST_TOKEN!,
  });

  const ratelimit = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(requests, window),
    prefix,
    analytics: true,
  });

  return (identifier) => ratelimit.limit(identifier);
}

function getLimitFn(bucket: RateLimitBucket): LimitFn | null {
  if (bucket === "query") {
    if (queryLimitFn === undefined) {
      queryLimitFn = createLimiter(QUERY_LIMIT.requests, QUERY_LIMIT.window, "ragscope:ratelimit:query");
    }
    return queryLimitFn;
  }

  if (documentsLimitFn === undefined) {
    documentsLimitFn = createLimiter(
      DOCUMENTS_LIMIT.requests,
      DOCUMENTS_LIMIT.window,
      "ragscope:ratelimit:documents"
    );
  }
  return documentsLimitFn;
}

/** Prefer authenticated user id; fall back to client IP for anonymous edge cases. */
export function resolveRateLimitIdentifier(userId: string | undefined | null, request: Request): string {
  if (userId) return `user:${userId}`;

  const forwarded = request.headers.get("x-forwarded-for");
  const fromForwarded = forwarded?.split(",")[0]?.trim();
  const ip =
    fromForwarded ||
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("cf-connecting-ip")?.trim() ||
    "unknown";

  return `ip:${ip}`;
}

function retryAfterFromReset(resetMs: number): number | null {
  if (!Number.isFinite(resetMs)) return null;
  const seconds = Math.ceil((resetMs - Date.now()) / 1000);
  return seconds > 0 ? seconds : 1;
}

/**
 * Sliding-window check. Returns `{ allowed: true }` when Upstash is unset,
 * disabled, or errors — local demos must not break (fail open).
 */
export async function checkRateLimit(
  bucket: RateLimitBucket,
  identifier: string,
  options?: { limitFn?: LimitFn | null }
): Promise<RateLimitCheck> {
  const limitFn = options?.limitFn !== undefined ? options.limitFn : getLimitFn(bucket);

  if (!limitFn) {
    return { allowed: true };
  }

  try {
    const result = await limitFn(identifier);
    if (result.success) {
      return { allowed: true };
    }
    return {
      allowed: false,
      retryAfterSeconds: retryAfterFromReset(result.reset),
    };
  } catch (error) {
    console.warn(
      "[rate-limit] Upstash request failed — failing open.",
      error instanceof Error ? error.message : error
    );
    return { allowed: true };
  }
}

/** Shared 429 ApiError + optional Retry-After for BFF routes. */
export function rateLimitExceededResponse(retryAfterSeconds: number | null = null) {
  const headers: Record<string, string> = {};
  if (retryAfterSeconds != null && retryAfterSeconds > 0) {
    headers["Retry-After"] = String(retryAfterSeconds);
  }

  return apiError(
    "rate_limit_exceeded",
    "Too many requests. Please wait and try again.",
    429,
    Object.keys(headers).length > 0 ? { headers } : undefined
  );
}

/** Test-only: reset cached limiters and the one-shot fail-open warning flag. */
export function __resetRateLimitStateForTests(): void {
  warnedFailOpen = false;
  queryLimitFn = undefined;
  documentsLimitFn = undefined;
}

export { hasUpstashEnv, isRateLimitDisabled };
