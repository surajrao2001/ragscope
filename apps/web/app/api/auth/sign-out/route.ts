import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { SupabaseEnvError } from "@/lib/supabase/env";
import { apiError } from "@/lib/auth/apiError";

export const dynamic = "force-dynamic";

export async function POST() {
  let supabase;
  try {
    supabase = await createClient();
  } catch (error) {
    if (error instanceof SupabaseEnvError) {
      return apiError(error.code, error.message, 503);
    }
    throw error;
  }

  const { error } = await supabase.auth.signOut();
  if (error) {
    return apiError("sign_out_failed", error.message, 500);
  }

  return NextResponse.json({ ok: true });
}
