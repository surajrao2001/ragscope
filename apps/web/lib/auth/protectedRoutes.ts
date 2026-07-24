/**
 * Pure route-classification helpers for `apps/web/middleware.ts`, kept
 * dependency-free (no `next/server`) so they can be unit tested directly
 * instead of through a flaky, fully-mocked Next.js middleware harness.
 */

/** Path prefixes that require a signed-in session (blueprint §9, §7 `(dashboard)`). */
export const PROTECTED_PATH_PREFIXES = ["/documents", "/workbench"] as const;

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/** Builds the `/login?next=...` redirect target for an unauthenticated request. */
export function buildLoginRedirectPath(pathname: string, search: string): string {
  const target = `${pathname}${search}`;
  const params = new URLSearchParams({ next: target });
  return `/login?${params.toString()}`;
}
