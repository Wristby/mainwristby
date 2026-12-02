import { describe, expect, it, vi } from "vitest";
import {
  Chrono24ListingUrlError,
  normalizeChrono24ListingUrl,
  parseChrono24ListingHtml,
  scrapeChrono24Listing,
} from "./chrono24-listing-scraper";

const listingUrl = "https://www.chrono24.com/hublot/big-bang--id47513775.htm";

const listingHtml = `
  <a href="/hublot/index.htm" data-interaction-event-name="interact_textlink"
    data-interaction-event-context="brand" data-interaction-event-type="click">Hublot</a>
  <a href="/search/index.htm?catalogModelId=1806&amp;dosearch=true&amp;manufacturerIds=118"
    data-interaction-event-name="interact_textlink" data-interaction-event-type="click">Big Bang</a>
  <a href="/hublot/ref-301sb131rx.htm" data-interaction-event-name="interact_textlink"
    data-interaction-event-context="refid" data-interaction-event-type="click">301.SB.131.RX</a>
  <div class="d-flex justify-content-between">
    Original box, original papers
    <button type="button" class="js-tooltip" aria-label="Learn more about Scope of delivery">
      <i class="i-info" role="img" aria-hidden="true"></i>
    </button>
  </div>
  <span class="h3 m-t-0 m-b-1">€5,200</span>
`;

describe("Chrono24 listing parsing", () => {
  it("extracts the supplied brand, model, reference, delivery scope, and price selectors", () => {
    expect(parseChrono24ListingHtml(listingHtml)).toEqual({
      brand: "Hublot",
      model: "Big Bang",
      reference: "301.SB.131.RX",
      priceText: "€5,200",
      scopeOfDelivery: "Original box, original papers",
      boxIncluded: true,
      papersIncluded: true,
      scrapeStatus: "success",
      scrapeError: null,
    });
  });

  it("marks missing fields as partial and explains what needs manual review", () => {
    const result = parseChrono24ListingHtml('<span class="h3 m-t-0 m-b-1">€5,200</span>');
    expect(result.scrapeStatus).toBe("partial");
    expect(result.priceText).toBe("€5,200");
    expect(result.scrapeError).toContain("brand, model, reference, scope of delivery");
    expect(result.boxIncluded).toBeNull();
    expect(result.papersIncluded).toBeNull();
  });

  it("recognizes an explicit scope that excludes both box and papers", () => {
    const result = parseChrono24ListingHtml(`
      <div class="d-flex justify-content-between">
        No box or papers
        <button aria-label="Learn more about Scope of delivery"></button>
      </div>
    `);
    expect(result.boxIncluded).toBe(false);
    expect(result.papersIncluded).toBe(false);
  });

  it("keeps an unmentioned accessory unknown instead of claiming it is absent", () => {
    const result = parseChrono24ListingHtml(`
      <div class="d-flex justify-content-between">
        Original papers
        <button aria-label="Learn more about Scope of delivery"></button>
      </div>
    `);
    expect(result.boxIncluded).toBeNull();
    expect(result.papersIncluded).toBe(true);
  });

  it("canonicalizes listing URLs and removes tracking parameters", () => {
    expect(normalizeChrono24ListingUrl(`${listingUrl}?utm_source=mail#details`)).toBe(listingUrl);
  });

  it("rejects non-Chrono24 hosts and non-listing paths", () => {
    expect(() => normalizeChrono24ListingUrl("https://example.com/hublot--id47513775.htm"))
      .toThrow(Chrono24ListingUrlError);
    expect(() => normalizeChrono24ListingUrl("https://www.chrono24.com/hublot/index.htm"))
      .toThrow(Chrono24ListingUrlError);
  });

  it("keeps a clear manual-entry path when Chrono24 blocks the request", async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 403 })) as unknown as typeof fetch;
    const result = await scrapeChrono24Listing(listingUrl, fetcher);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(result.scrapeStatus).toBe("failed");
    expect(result.scrapeError).toContain("blocked the automatic request");
  });

  it("does not follow redirects to other domains", async () => {
    const fetcher = vi.fn(async () => new Response(null, {
      status: 302,
      headers: { location: "https://example.com/collect" },
    })) as unknown as typeof fetch;
    const result = await scrapeChrono24Listing(listingUrl, fetcher);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(result.scrapeStatus).toBe("failed");
  });
});
