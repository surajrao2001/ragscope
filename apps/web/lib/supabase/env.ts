/**
 * Reading Supabase's public config through one helper keeps the "missing
 * env" failure mode identical (and gracefully typed) across the browser
 * client, the server client, and the middleware helper, instead of each
 * one throwing a differently-worded error.
 *
 * IMPORTANT: `process.env.NEXT_PUBLIC_*` must appear as literal member
 * expressions (not destructured off a variable) so Next.js's build-time
 * inlining can replace them in the browser bundle — see
 * https://nextjs.org/docs/app/building-your-application/configuring/environment-variables#bundling-environment-variables-for-the-browser
 */
export interface SupabaseEnv {
  url: string;
  anonKey: string;
}

export class SupabaseEnvError extends Error {
  code = "supabase_not_configured" as const;

  constructor() {
    super(
      "Supabase auth is not configured: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (see .env.example)."
    );
    this.name = "SupabaseEnvError";
  }
}

/** `overrides` exists so this stays unit-testable without mutating global `process.env`. */
export function readSupabaseEnv(overrides?: Partial<SupabaseEnv>): SupabaseEnv | null {
  const url = overrides?.url ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = overrides?.anonKey ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return null;
  }

  return { url, anonKey };
}

export function isSupabaseConfigured(overrides?: Partial<SupabaseEnv>): boolean {
  return readSupabaseEnv(overrides) !== null;
}

export function requireSupabaseEnv(overrides?: Partial<SupabaseEnv>): SupabaseEnv {
  const env = readSupabaseEnv(overrides);
  if (!env) {
    throw new SupabaseEnvError();
  }
  return env;
}
