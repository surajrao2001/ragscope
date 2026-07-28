import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { buildLoginRedirectPath, isProtectedPath } from "@/lib/auth/protectedRoutes";

/**
 * Runs on every non-static request: refreshes the Supabase session cookie
 * (blueprint §9 — Next.js holds the session, browser never sees raw
 * tokens) and redirects unauthenticated users away from protected
 * `(dashboard)` routes. Public routes (`/`, `/login`, the OAuth callback)
 * and API routes are left to handle their own session checks so they can
 * return JSON 401s instead of an HTML redirect.
 */
export async function middleware(request: NextRequest) {
  const { response, user } = await updateSession(request);
  const { pathname, search } = request.nextUrl;

  if (isProtectedPath(pathname) && !user) {
    const redirectUrl = new URL(buildLoginRedirectPath(pathname, search), request.url);
    return NextResponse.redirect(redirectUrl);
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Match every request except:
     * - Next.js internals and static assets
     * - the OAuth callback route, which needs to run before any session
     *   exists and shouldn't be redirected
     */
    "/((?!_next/static|_next/image|favicon.ico|api/auth/callback|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
