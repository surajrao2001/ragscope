"use client";

import { createBrowserClient } from "@supabase/ssr";
import { requireSupabaseEnv } from "./env";

/**
 * Browser-side Supabase client. Only used for actions that must originate
 * client-side (OAuth redirects via `signInWithOAuth`, `onAuthStateChange`
 * listeners). Email/password sign-in and sign-up go through the
 * `/api/auth/*` route handlers instead, so the session cookie is always
 * written by the server (httpOnly) rather than by client-side JS.
 *
 * Throws `SupabaseEnvError` if the public env vars are missing — callers
 * should catch this and render a clear "auth not configured" state rather
 * than crashing the page.
 */
export function createClient() {
  const { url, anonKey } = requireSupabaseEnv();
  return createBrowserClient(url, anonKey);
}
