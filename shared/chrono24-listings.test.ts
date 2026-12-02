import { describe, expect, it } from "vitest";
import {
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
