import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { SupabaseEnvError } from "@/lib/supabase/env";

/**
 * Resolves the current session user for Server Components and Route
 * Handlers. Returns `null` both when there's no session *and* when
 * Supabase isn't configured (server callers should already know which
 * case applies via `middleware.ts` having already redirected/allowed the
 * request through; API routes treat both cases as "unauthenticated").
 */
export async function getSessionUser(): Promise<User | null> {
  let supabase;
  try {
    supabase = await createClient();
  } catch (error) {
    if (error instanceof SupabaseEnvError) {
      return null;
    }
    throw error;
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  return user;
}
