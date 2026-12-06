import { describe, expect, it } from "vitest";
import { buildRedditFirstComment, buildRedditPostTitle } from "@/lib/reddit-listing-copy";

const watch = {
  brand: "Rolex",
  model: "Submariner",
  referenceNumber: "126610LN",
  year: 2018,
  condition: "Very Good" as const,
  box: true,
  papers: false,
  listPrice: 1_000_000,
  description: "Recently serviced and keeping time well.",
};

describe("Reddit watch listing copy", () => {
  it("builds a WTS title from public watch details", () => {
    expect(buildRedditPostTitle(watch)).toBe("[WTS] Rolex Submariner 126610LN 2018 (Box)");
  });

  it("includes the asking price and listing details without internal fields", () => {
    const comment = buildRedditFirstComment(watch, value => `€${(value / 100).toFixed(2)}`);

    expect(comment).toContain("Reference: 126610LN");
    expect(comment).toContain("Year: 2018");
    expect(comment).toContain("Condition: Very Good");
    expect(comment).toContain("Box & papers: Box only");
    expect(comment).toContain("Recently serviced and keeping time well.");
    expect(comment).toContain("Asking price: €10000.00");
    expect(comment).not.toContain("serial");
    expect(comment).not.toContain("purchase price");
  });

  it("leaves a clear price prompt when no asking price is recorded", () => {
    const comment = buildRedditFirstComment({ ...watch, listPrice: null }, value => `€${value}`);
    expect(comment).toContain("Add your price before posting.");
  });

  it("replaces the saved description with the generated Reddit description and keeps sale details", () => {
    const comment = buildRedditFirstComment(
      watch,
      value => `€${(value / 100).toFixed(2)}`,
      "A newly generated, concise Reddit description.",
    );
    expect(comment).toContain("A newly generated, concise Reddit description.");
    expect(comment).not.toContain("Recently serviced and keeping time well.");
    expect(comment).toContain("Asking price: €10000.00");
    expect(comment).toContain("shipping and payment terms");
  });
});
