import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { SupabaseEnvError } from "@/lib/supabase/env";
import { apiError } from "@/lib/auth/apiError";

export const dynamic = "force-dynamic";

interface SignInBody {
  email?: unknown;
  password?: unknown;
}

/**
 * Email/password sign-in. Runs server-side (rather than the browser
 * calling supabase-js directly) so the session is written as an httpOnly
 * cookie by the server client — the browser only ever sees this route's
 * JSON response, never the access/refresh tokens themselves.
 */
export async function POST(request: Request) {
  let body: SignInBody;
  try {
    body = await request.json();
  } catch {
    return apiError("invalid_body", "Expected a JSON body with email and password.", 400);
  }

  const { email, password } = body;
  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    return apiError("missing_fields", "Email and password are required.", 400);
  }

  let supabase;
  try {
    supabase = await createClient();
  } catch (error) {
    if (error instanceof SupabaseEnvError) {
      return apiError(error.code, error.message, 503);
    }
    throw error;
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return apiError("invalid_credentials", error.message, 401);
  }

  return NextResponse.json({ user: { id: data.user.id, email: data.user.email } });
}
