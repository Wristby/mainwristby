import { load } from "cheerio";

const ALLOWED_HOSTS = new Set(["chrono24.com", "www.chrono24.com"]);
const MAX_HTML_BYTES = 2_000_000;
const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 12_000;

export type Chrono24ScrapeStatus = "success" | "partial" | "failed";

export type Chrono24ScrapedListing = {
  brand: string;
  model: string;
  reference: string;
  priceText: string;
  scopeOfDelivery: string;
  boxIncluded: boolean | null;
  papersIncluded: boolean | null;
  scrapeStatus: Chrono24ScrapeStatus;
  scrapeError: string | null;
};

export class Chrono24ListingUrlError extends Error {}

export function normalizeChrono24ListingUrl(input: string): string {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new Chrono24ListingUrlError("Enter a valid Chrono24 listing URL.");
  }

  if (
    url.protocol !== "https:"
    || !ALLOWED_HOSTS.has(url.hostname.toLowerCase())
    || url.username
    || url.password
    || (url.port && url.port !== "443")
    || !/--id\d+\.htm$/i.test(url.pathname)
  ) {
    throw new Chrono24ListingUrlError("Use a public HTTPS listing URL from chrono24.com.");
  }

  // Listing IDs live in the path. Strip arbitrary query strings and fragments
  // so saved links are stable and duplicate submissions can be detected.
  return `https://www.chrono24.com${url.pathname}`;
}

function cleanText(value: string): string {
  return value.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

function hasIncludedItem(scope: string, item: "box" | "papers"): boolean | null {
  if (!scope) return null;
  const text = scope.toLowerCase();
  if (/\bno\s+(?:original\s+)?box\s+(?:or|and)\s+(?:original\s+)?papers?\b/.test(text)) {
    return false;
  }
  const itemPattern = item === "box" ? /\bbox(?:es)?\b/ : /\bpaper(?:s)?\b/;
  const negativePattern = item === "box"
    ? /\b(?:no|without|missing)\s+(?:the\s+)?(?:original\s+)?box(?:es)?\b|\bbox(?:es)?\s+(?:not|isn't|aren't)\s+included\b/
    : /\b(?:no|without|missing)\s+(?:the\s+)?(?:original\s+)?papers?\b|\bpapers?\s+(?:not|aren't)\s+included\b/;
  if (negativePattern.test(text)) return false;
  return itemPattern.test(text) ? true : null;
}

export function parseChrono24ListingHtml(html: string): Chrono24ScrapedListing {
  const $ = load(html);
  const textAt = (selector: string) => cleanText($(selector).first().text());

  const brand = textAt('a[data-interaction-event-context="brand"]');
  const model = textAt('a[href*="catalogModelId="]');
  const reference = textAt('a[data-interaction-event-context="refid"]');
  const priceText = textAt("span.h3.m-t-0.m-b-1");
  const scopeButton = $('button[aria-label="Learn more about Scope of delivery"]').first();
  const scopeContainer = scopeButton.closest("div.d-flex.justify-content-between");
  const scopeOfDelivery = scopeContainer.length
    ? cleanText(scopeContainer.clone().find("button").remove().end().text())
    : "";

  const populatedFields = [brand, model, reference, priceText, scopeOfDelivery]
    .filter((value) => value.length > 0).length;
  const missingFields = [
    !brand && "brand",
    !model && "model",
    !reference && "reference",
    !priceText && "price",
    !scopeOfDelivery && "scope of delivery",
  ].filter(Boolean);
  const scrapeStatus: Chrono24ScrapeStatus = populatedFields === 5
    ? "success"
    : populatedFields === 0
      ? "failed"
      : "partial";

  return {
    brand,
    model,
    reference,
    priceText,
    scopeOfDelivery,
    boxIncluded: hasIncludedItem(scopeOfDelivery, "box"),
    papersIncluded: hasIncludedItem(scopeOfDelivery, "papers"),
    scrapeStatus,
    scrapeError: missingFields.length
      ? `Could not find ${missingFields.join(", ")}. Review or enter those details manually.`
      : null,
  };
}

async function readLimitedHtml(response: Response): Promise<string> {
  const contentLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_HTML_BYTES) {
    throw new Error("Chrono24's page is too large to import.");
  }
  if (!response.body) return response.text();

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_HTML_BYTES) {
        await reader.cancel();
        throw new Error("Chrono24's page is too large to import.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(combined);
}

async function fetchChrono24ListingHtml(url: string, fetcher: typeof fetch): Promise<string> {
  let target = normalizeChrono24ListingUrl(url);
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    const response = await fetcher(target, {
      headers: { Accept: "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      redirect: "manual",
    });

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location || redirects === MAX_REDIRECTS) {
        throw new Error("Chrono24 redirected too many times. Enter the listing details manually.");
      }
      target = normalizeChrono24ListingUrl(new URL(location, target).toString());
      continue;
    }

    if (response.status === 403 || response.status === 429) {
      throw new Error("Chrono24 blocked the automatic request. Enter the listing details manually.");
    }
    if (!response.ok) {
      throw new Error(`Chrono24 returned an error (${response.status}). Enter the listing details manually.`);
    }
    if (!(response.headers.get("content-type") || "").toLowerCase().includes("html")) {
      throw new Error("Chrono24 did not return a listing page. Enter the details manually.");
    }
    return readLimitedHtml(response);
  }
  throw new Error("Chrono24 redirected too many times. Enter the listing details manually.");
}

function friendlyFetchError(error: unknown): string {
  if (error instanceof Error && /timed out|timeout/i.test(error.name + " " + error.message)) {
    return "Chrono24 took too long to respond. Enter the listing details manually.";
  }
  if (error instanceof Error && error.message.includes("Enter the")) return error.message;
  return "Could not fetch this Chrono24 page. Enter the listing details manually.";
}

export async function scrapeChrono24Listing(
  url: string,
  fetcher: typeof fetch = fetch,
): Promise<Chrono24ScrapedListing> {
  try {
    const html = await fetchChrono24ListingHtml(url, fetcher);
    return parseChrono24ListingHtml(html);
  } catch (error) {
    return {
      brand: "",
      model: "",
      reference: "",
      priceText: "",
      scopeOfDelivery: "",
      boxIncluded: null,
      papersIncluded: null,
      scrapeStatus: "failed",
      scrapeError: friendlyFetchError(error),
    };
  }
}
