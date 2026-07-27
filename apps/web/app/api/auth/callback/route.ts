import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { SupabaseEnvError } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

/**
 * Supabase Auth callback (blueprint §8: `/api/auth/callback`). OAuth
 * providers (and email "magic link"/confirmation links) redirect the
 * browser here with a `?code=...` param; exchanging it for a session sets
 * the httpOnly session cookies via the server Supabase client.
 *
 * A GET handler is used — not POST — because this URL is hit by a
 * top-level browser navigation initiated by the OAuth provider/email
 * client, which cannot carry a request body.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = sanitizeNext(searchParams.get("next"));

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=missing_code`);
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(error.message)}`);
    }
  } catch (error) {
    const message = error instanceof SupabaseEnvError ? "auth_not_configured" : "unexpected_error";
    return NextResponse.redirect(`${origin}/login?error=${message}`);
  }

  return NextResponse.redirect(`${origin}${next}`);
}

/** Only ever redirect back into this app, never to an attacker-supplied absolute URL. */
function sanitizeNext(next: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return "/documents";
  }
  return next;
}
