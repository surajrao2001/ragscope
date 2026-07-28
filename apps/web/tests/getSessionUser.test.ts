import { beforeEach, describe, expect, it, vi } from "vitest";
import { SupabaseEnvError } from "@/lib/supabase/env";

const createClient = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/server", () => ({
  createClient,
}));

import { getSessionUser } from "@/lib/auth/getSessionUser";

describe("getSessionUser", () => {
  beforeEach(() => {
    createClient.mockReset();
  });

  it("returns the authenticated user when a session exists", async () => {
    const user = { id: "user-1", email: "dev@example.com" };
    createClient.mockResolvedValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user } }) },
    });

    await expect(getSessionUser()).resolves.toEqual(user);
  });

  it("returns null when there is no session user", async () => {
    createClient.mockResolvedValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: null } }) },
    });

    await expect(getSessionUser()).resolves.toBeNull();
  });

  it("returns null when Supabase env is missing", async () => {
    createClient.mockRejectedValue(new SupabaseEnvError());

    await expect(getSessionUser()).resolves.toBeNull();
  });

  it("rethrows unexpected createClient failures", async () => {
    createClient.mockRejectedValue(new Error("boom"));

    await expect(getSessionUser()).rejects.toThrow("boom");
  });
});
