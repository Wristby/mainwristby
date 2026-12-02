import { describe, expect, it } from "vitest";
import {
  DEFAULT_CHRONO24_LISTING_ALERT_DAYS,
  calculateChrono24MaxBuyPriceCents,
  chrono24ListingAlertDaysSchema,
  chrono24ListingCreateInputSchema,
  chrono24ListingScrapeResultSchema,
  chrono24ListingUpdateInputSchema,
  getChrono24ListingAgeDays,
  isChrono24ListingAlertDue,
} from "./chrono24-listings";

describe("Chrono24 listing age", () => {
  const listingDate = new Date("2026-01-01T12:00:00.000Z");

  it("counts completed 24-hour days since the listing date", () => {
    expect(getChrono24ListingAgeDays(listingDate, new Date("2026-01-31T11:59:59.999Z"))).toBe(29);
    expect(getChrono24ListingAgeDays(listingDate, new Date("2026-01-31T12:00:00.000Z"))).toBe(30);
  });

  it("becomes due at the exact per-listing threshold and not before", () => {
    expect(isChrono24ListingAlertDue(listingDate, 30, new Date("2026-01-31T11:59:59.999Z"))).toBe(false);
    expect(isChrono24ListingAlertDue(listingDate, 30, new Date("2026-01-31T12:00:00.000Z"))).toBe(true);
  });

  it("does not count a future listing date as elapsed time", () => {
    expect(getChrono24ListingAgeDays(listingDate, new Date("2025-12-31T12:00:00.000Z"))).toBe(0);
    expect(isChrono24ListingAlertDue(listingDate, 1, new Date("2025-12-31T12:00:00.000Z"))).toBe(false);
  });

  it("uses a selected historical date for the age threshold", () => {
    expect(getChrono24ListingAgeDays("2025-12-01T00:00:00.000Z", new Date("2025-12-17T12:00:00.000Z"))).toBe(16);
    expect(isChrono24ListingAlertDue("2025-12-01T00:00:00.000Z", 16, new Date("2025-12-17T12:00:00.000Z"))).toBe(true);
  });

  it("keeps the new-listing default at 16 days", () => {
    expect(DEFAULT_CHRONO24_LISTING_ALERT_DAYS).toBe(16);
  });

  it("accepts only whole-day alert thresholds within the supported range", () => {
    expect(chrono24ListingAlertDaysSchema.parse(16)).toBe(16);
    expect(chrono24ListingAlertDaysSchema.safeParse(0).success).toBe(false);
    expect(chrono24ListingAlertDaysSchema.safeParse(1.5).success).toBe(false);
    expect(chrono24ListingAlertDaysSchema.safeParse(3651).success).toBe(false);
  });
});

describe("Chrono24 listing notes", () => {
  it("defaults new listing notes to an empty string and trims saved text", () => {
    const created = chrono24ListingCreateInputSchema.parse({
      url: "https://www.chrono24.com/hublot/big-bang--id47513775.htm",
      listingDate: "2026-01-01T00:00:00.000Z",
      alertAfterDays: 30,
    });
    expect(created.notes).toBe("");
    expect(created.listingDate).toBe("2026-01-01T00:00:00.000Z");
    expect(chrono24ListingUpdateInputSchema.parse({ notes: "  Call the seller next week  " }).notes)
      .toBe("Call the seller next week");
  });

  it("rejects notes longer than the supported field limit", () => {
    expect(() => chrono24ListingUpdateInputSchema.parse({ notes: "x".repeat(4001) })).toThrow();
  });

  it("accepts editable listing details after a scrape attempt", () => {
    const created = chrono24ListingCreateInputSchema.parse({
      url: "https://www.chrono24.com/hublot/big-bang--id47513775.htm",
      alertAfterDays: 16,
      brand: "Hublot",
      model: "Big Bang",
      reference: "301.SB.131.RX",
      priceText: "€5,200",
      scopeOfDelivery: "Original box, original papers",
      boxIncluded: true,
      papersIncluded: true,
      manualDetailsEdited: true,
      scrapeAttempt: {
        scrapeStatus: "failed",
        scrapeError: "Chrono24 blocked the automatic request.",
      },
    });
    expect(created.brand).toBe("Hublot");
    expect(created.scrapeAttempt?.scrapeStatus).toBe("failed");
    expect(created.manualDetailsEdited).toBe(true);
  });

  it("validates the data returned by the pre-save scrape endpoint", () => {
    expect(chrono24ListingScrapeResultSchema.parse({
      brand: "Hublot",
      model: "Big Bang",
      reference: "301.SB.131.RX",
      priceText: "€5,200",
      scopeOfDelivery: "Original box, original papers",
      boxIncluded: true,
      papersIncluded: true,
      scrapeStatus: "success",
      scrapeError: null,
    }).scrapeStatus).toBe("success");
  });
});

describe("Chrono24 maximum buy price", () => {
  it("calculates the highest buy price that preserves the requested margin after commission", () => {
    expect(calculateChrono24MaxBuyPriceCents(500_000, 12.5, 6.5)).toBe(405_000);
  });

  it("returns no target without a resale estimate or when the rates leave no purchase budget", () => {
    expect(calculateChrono24MaxBuyPriceCents(null, 12.5, 6.5)).toBeNull();
    expect(calculateChrono24MaxBuyPriceCents(500_000, 94, 6.5)).toBeNull();
    expect(calculateChrono24MaxBuyPriceCents(0, 12.5, 6.5)).toBeNull();
  });

  it("accepts an optional resale estimate and rejects non-positive values", () => {
    expect(chrono24ListingCreateInputSchema.parse({
      url: "https://www.chrono24.com/hublot/big-bang--id47513775.htm",
      alertAfterDays: 16,
      expectedResalePriceCents: 650_000,
    }).expectedResalePriceCents).toBe(650_000);
    expect(() => chrono24ListingUpdateInputSchema.parse({ expectedResalePriceCents: 0 })).toThrow();
  });
});
