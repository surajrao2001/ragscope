import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { readSupabaseEnv } from "./env";
import type { User } from "@supabase/supabase-js";

export interface SessionRefreshResult {
  response: NextResponse;
  user: User | null;
}

/**
 * Refreshes the Supabase session cookie (if present) on every request and
 * returns the current user, if any. Split out from `middleware.ts` so the
 * route-protection logic there stays a thin, easily-testable layer over
 * this Supabase-specific plumbing.
 *
 * If Supabase env vars aren't configured, this is a no-op that treats every
 * request as unauthenticated — protected routes still redirect to `/login`,
 * which then renders its own "auth not configured" message rather than the
 * app crashing.
 */
export async function updateSession(request: NextRequest): Promise<SessionRefreshResult> {
  let response = NextResponse.next({ request });

  const env = readSupabaseEnv();
  if (!env) {
    return { response, user: null };
  }

  const supabase = createServerClient(env.url, env.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // IMPORTANT: getUser() (not getSession()) re-validates the JWT against
  // Supabase Auth on every call, rather than trusting an unverified cookie.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { response, user };
}
