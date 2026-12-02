import { describe, expect, it } from "vitest";
import {
  chrono24ListingCreateInputSchema,
  chrono24ListingUpdateInputSchema,
  getChrono24ListingAgeDays,
  isChrono24ListingAlertDue,
} from "./chrono24-listings";

describe("Chrono24 listing age", () => {
  const addedAt = new Date("2026-01-01T12:00:00.000Z");

  it("counts completed 24-hour days since the listing was added", () => {
    expect(getChrono24ListingAgeDays(addedAt, new Date("2026-01-31T11:59:59.999Z"))).toBe(29);
    expect(getChrono24ListingAgeDays(addedAt, new Date("2026-01-31T12:00:00.000Z"))).toBe(30);
  });

  it("becomes due at the exact per-listing threshold and not before", () => {
    expect(isChrono24ListingAlertDue(addedAt, 30, new Date("2026-01-31T11:59:59.999Z"))).toBe(false);
    expect(isChrono24ListingAlertDue(addedAt, 30, new Date("2026-01-31T12:00:00.000Z"))).toBe(true);
  });

  it("does not count a future added date as elapsed time", () => {
    expect(getChrono24ListingAgeDays(addedAt, new Date("2025-12-31T12:00:00.000Z"))).toBe(0);
    expect(isChrono24ListingAlertDue(addedAt, 1, new Date("2025-12-31T12:00:00.000Z"))).toBe(false);
  });
});

describe("Chrono24 listing notes", () => {
  it("defaults new listing notes to an empty string and trims saved text", () => {
    const created = chrono24ListingCreateInputSchema.parse({
      url: "https://www.chrono24.com/hublot/big-bang--id47513775.htm",
      alertAfterDays: 30,
    });
    expect(created.notes).toBe("");
    expect(chrono24ListingUpdateInputSchema.parse({ notes: "  Call the seller next week  " }).notes)
      .toBe("Call the seller next week");
  });

  it("rejects notes longer than the supported field limit", () => {
    expect(() => chrono24ListingUpdateInputSchema.parse({ notes: "x".repeat(4001) })).toThrow();
  });
});
