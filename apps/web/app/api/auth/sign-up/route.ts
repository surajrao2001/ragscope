import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { SupabaseEnvError } from "@/lib/supabase/env";
import { apiError } from "@/lib/auth/apiError";

export const dynamic = "force-dynamic";

interface SignUpBody {
  email?: unknown;
  password?: unknown;
}

const MIN_PASSWORD_LENGTH = 8;

/**
 * Email/password sign-up. If the Supabase project has email confirmation
 * enabled, `data.session` comes back `null` and the caller should show a
 * "check your email" state rather than treat this as an immediate sign-in.
 */
export async function POST(request: Request) {
  let body: SignUpBody;
  try {
    body = await request.json();
  } catch {
    return apiError("invalid_body", "Expected a JSON body with email and password.", 400);
  }

  const { email, password } = body;
  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    return apiError("missing_fields", "Email and password are required.", 400);
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return apiError(
      "weak_password",
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
      400
    );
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

  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) {
    return apiError("sign_up_failed", error.message, 400);
  }

  return NextResponse.json({
    user: data.user ? { id: data.user.id, email: data.user.email } : null,
    requiresEmailConfirmation: data.session === null,
  });
}
