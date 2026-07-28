import { describe, expect, it } from "vitest";
import { formatDate, formatLatency } from "@/lib/utils/format";

describe("format helpers", () => {
  it("formats an ISO date for display", () => {
    expect(formatDate("2026-01-15T12:00:00.000Z")).toMatch(/Jan/);
    expect(formatDate("2026-01-15T12:00:00.000Z")).toMatch(/15/);
    expect(formatDate("2026-01-15T12:00:00.000Z")).toMatch(/2026/);
  });

  it.each([
    [142, "142ms"],
    [999, "999ms"],
    [1000, "1.00s"],
    [1500, "1.50s"],
  ])("formatLatency(%i) -> %s", (ms, expected) => {
    expect(formatLatency(ms)).toBe(expected);
  });
});
