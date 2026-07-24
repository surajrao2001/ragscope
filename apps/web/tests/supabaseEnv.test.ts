import { describe, expect, it } from "vitest";
import {
  isSupabaseConfigured,
  readSupabaseEnv,
  requireSupabaseEnv,
  SupabaseEnvError,
} from "@/lib/supabase/env";

describe("readSupabaseEnv", () => {
  it("returns null when either value is missing", () => {
    expect(readSupabaseEnv({ url: undefined, anonKey: undefined })).toBeNull();
    expect(readSupabaseEnv({ url: "https://x.supabase.co", anonKey: undefined })).toBeNull();
    expect(readSupabaseEnv({ url: undefined, anonKey: "anon-key" })).toBeNull();
  });

  it("returns the config when both values are present", () => {
    expect(
      readSupabaseEnv({ url: "https://x.supabase.co", anonKey: "anon-key" })
    ).toEqual({ url: "https://x.supabase.co", anonKey: "anon-key" });
  });
});

describe("isSupabaseConfigured", () => {
  it("mirrors readSupabaseEnv's null-ness", () => {
    expect(isSupabaseConfigured({ url: undefined, anonKey: undefined })).toBe(false);
    expect(isSupabaseConfigured({ url: "https://x.supabase.co", anonKey: "anon-key" })).toBe(true);
  });
});

describe("requireSupabaseEnv", () => {
  it("throws a SupabaseEnvError when not configured", () => {
    expect(() => requireSupabaseEnv({ url: undefined, anonKey: undefined })).toThrow(
      SupabaseEnvError
    );
  });

  it("returns the config when configured", () => {
    expect(
      requireSupabaseEnv({ url: "https://x.supabase.co", anonKey: "anon-key" })
    ).toEqual({ url: "https://x.supabase.co", anonKey: "anon-key" });
  });
});
