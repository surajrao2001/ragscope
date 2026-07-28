import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { requireSupabaseEnv } from "./env";

/**
 * Server-side Supabase client for Server Components, Route Handlers, and
 * Server Actions. Session state lives entirely in httpOnly cookies managed
 * through the Next.js `cookies()` API — the browser never sees raw tokens.
 *
 * `cookies().set` throws when called from a Server Component render (the
 * response has already started streaming); that's expected there because
 * `apps/web/middleware.ts` is responsible for refreshing the session cookie
 * on every request. Route Handlers and Server Actions *can* mutate cookies,
 * so the same helper works for both without special-casing callers.
 */
export async function createClient() {
  const { url, anonKey } = requireSupabaseEnv();
  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component — safe to ignore, the
          // middleware session refresh covers this case.
        }
      },
    },
  });
}
