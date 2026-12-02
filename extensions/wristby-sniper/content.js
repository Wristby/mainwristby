/**
 * content.js — Wristby Sniper
 * Runs on all chrono24.com pages.
 * Responsibilities:
 *   1. Extract listing data (ref, price, scope) from product pages.
 *   2. Extract cheapest listing data from search result pages.
 *   3. Inject canned messages into the Chrono24 chat input.
 */

"use strict";

/* ── Helpers ──────────────────────────────────────────────────────── */

function textOf(el) {
  return el ? el.textContent.trim() : null;
}

function queryAny(selectors) {
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (el) return el;
  }
  return null;
}

/* ── Detect page type ─────────────────────────────────────────────── */

function isListingPage() {
  // Primary URL check: canonical Chrono24 product URL ends in --id<digits>.htm
  if (/-id\d{5,}\.htm/.test(location.pathname)) return true;
  // Broader numeric slug fallback (case-insensitive for any oddly-cased slugs)
  if (/\/[a-z0-9-]+\/[^/]+-\d{5,}\.htm/i.test(location.pathname)) return true;
  if (location.pathname.includes("/p/")) return true;
  // DOM-based fallbacks — try product schema/meta first (most reliable),
  // then Chrono24-specific UI elements
  if (document.querySelector("meta[property='og:type'][content='product']")) return true;
  if (document.querySelector("[itemprop='offers']")) return true;
  if (document.querySelector("[data-qa='article-id']")) return true;
  if (document.querySelector("[data-qa='price']")) return true;
  if (document.querySelector(".rbt-article-header")) return true;
  if (document.querySelector("a[data-interaction-event-context='refid']")) return true;
  return false;
}

function isSearchResultsPage() {
  return location.pathname.includes("/search/") ||
         !!document.querySelector(".rbt-search-results") ||
         !!document.querySelector("[data-testid='listing-card']") ||
         !!document.querySelector(".rbt-watch-list");
}

/* ── Extract listing page data ────────────────────────────────────── */

function extractRefNumber() {
  // Primary: Chrono24's ref-id link (most reliable)
  const refLink = document.querySelector("a[data-interaction-event-context='refid']");
  if (refLink) {
    const val = refLink.textContent.trim();
    if (val) return val;
  }

  // Fallback: structured data (LD+JSON)
  const ldJson = document.querySelector('script[type="application/ld+json"]');
  if (ldJson) {
    try {
      const data = JSON.parse(ldJson.textContent);
      if (data.sku) return data.sku;
      if (data.mpn) return data.mpn;
      if (Array.isArray(data["@graph"])) {
        for (const item of data["@graph"]) {
          if (item.sku || item.mpn) return item.sku || item.mpn;
        }
      }
    } catch (_) {}
  }

  // Fallback: label-value spec tables
  const candidates = [
    ...document.querySelectorAll("dt, th, .rbt-article-info-label, [class*='label'], [class*='key']"),
  ];
  for (const el of candidates) {
    const text = textOf(el);
    if (text && /reference|ref\.?\s*(?:no|num|number|#)?/i.test(text)) {
      const sibling = el.nextElementSibling ||
                      el.parentElement?.nextElementSibling?.querySelector("dd, td, [class*='value']");
      const val = textOf(sibling);
      if (val && val.length < 30) return val;
    }
  }

  return null;
}

function extractBrand() {
  const brandLink = document.querySelector(
    "a[data-interaction-event-context='brand']"
  );
  return textOf(brandLink) || extractBrandFromUrl() || null;
}

function extractModel() {
  const modelLink = queryAny([
    "a[href*='catalogModelId=']",
    "a[data-interaction-event-context='model']",
    "a[href*='--mod'][href$='.htm']",
    "[data-qa='model']",
    "[data-testid='model']",
    "[itemprop='model']",
  ]);
  const linkedModel = textOf(modelLink);
  if (linkedModel) return linkedModel;

  // Some listing layouts expose the model as a label/value specification instead of a catalog link.
  const labels = document.querySelectorAll(
    "dt, th, .rbt-article-info-label, [class*='label'], [class*='key'], [class*='spec-name']"
  );
  for (const label of labels) {
    const name = (textOf(label) || "").replace(/\s*:\s*$/, "").trim();
    if (!/^model(?:\s+name)?$/i.test(name)) continue;
    const valueNode = label.nextElementSibling ||
      label.parentElement?.nextElementSibling?.querySelector("dd, td, [class*='value']") ||
      label.parentElement?.querySelector("dd, td, [class*='value']");
    const value = textOf(valueNode);
    if (value && value.length < 120) return value;
  }

  // Structured data can contain a dedicated model value even when the visible link is absent.
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const parsed = JSON.parse(script.textContent);
      const items = Array.isArray(parsed)
        ? parsed
        : [parsed, ...(Array.isArray(parsed?.["@graph"]) ? parsed["@graph"] : [])];
      for (const item of items) {
        const model = typeof item?.model === "string" ? item.model : item?.model?.name;
        if (typeof model === "string" && model.trim()) return model.trim();
      }
    } catch (_) {}
  }

  // Chrono24 listing slugs usually contain the model when the page omits a model link.
  const pathSegments = location.pathname.split("/").filter(Boolean);
  if (pathSegments.length > 1) {
    let slug = pathSegments[pathSegments.length - 1];
    try {
      slug = decodeURIComponent(slug);
    } catch (_) {}
    slug = slug
      .replace(/(?:--|-)?id\d+\.htm$/i, "")
      .replace(/\.htm$/i, "")
      .replace(/--/g, "-")
      .replace(/-+/g, " ")
      .trim();
    if (slug) {
      return slug
        .split(/\s+/)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ");
    }
  }

  return null;
}

function extractPrice() {
  // Structured data price
  const priceEl = queryAny([
    ".h3.m-t-0.m-b-1",
    "[itemprop='price']",
    "[data-qa='price']",
    ".rbt-article-price",
    ".wt-text-body--large",
    ".article-price",
    "#article-price",
    "[class*='price'][class*='main']",
    "[class*='price'][class*='current']",
  ]);
  if (priceEl) {
    const content = priceEl.getAttribute("content") || textOf(priceEl);
    if (content && /[\d,.]/.test(content)) return content.trim();
  }

  // Scan for price pattern near top of page
  const allEls = document.querySelectorAll(
    "span, div, p, strong, h2, h3"
  );
  for (const el of allEls) {
    const t = textOf(el);
    if (t && /^[\$€£][\s]?[\d,]+(\.\d{2})?$/.test(t)) return t;
    if (t && /[\d,]{4,}[\s]?(USD|EUR|GBP|CHF|JPY)/.test(t)) return t;
  }

  return null;
}

function extractScopeOfDelivery() {
  // Primary: Chrono24's scope-of-delivery tooltip button is uniquely labelled
  const scopeBtn = document.querySelector(
    'button[aria-label="Learn more about Scope of delivery"]'
  );
  if (scopeBtn) {
    const parent = scopeBtn.parentElement;
    // Collect only text nodes (ignore the button's own content)
    const text = Array.from(parent.childNodes)
      .filter(n => n.nodeType === Node.TEXT_NODE)
      .map(n => n.textContent.trim())
      .filter(Boolean)
      .join(" ");
    if (text) return text;
  }

  // Fallback: label-value spec tables
  const labels = document.querySelectorAll(
    "dt, th, .rbt-article-info-label, [class*='label'], [class*='key'], [class*='spec-name']"
  );
  for (const el of labels) {
    const t = textOf(el);
    if (t && /scope|delivery|box|papers|included/i.test(t)) {
      const sibling = el.nextElementSibling ||
                      el.parentElement?.nextElementSibling?.querySelector("dd, td, [class*='value']");
      const val = textOf(sibling);
      if (val) return val;
    }
  }

  return "Not specified";
}

function extractIncludedStatus(scope, kind) {
  const value = (scope || "").trim().toLowerCase();
  if (!value || value === "not specified") return null;

  const item = kind === "box" ? "(?:box|case)" : "(?:papers?|documents?)";
  const itemPattern = new RegExp(`\\b${item}\\b`, "i");
  if (!itemPattern.test(value)) return null;

  const negativeBefore = new RegExp(
    `\\b(?:no|without|not included|not supplied|missing|excluded)\\s+(?:the\\s+)?(?:original\\s+)?${item}\\b`,
    "i"
  );
  const negativeAfter = new RegExp(
    `\\b${item}\\b(?:\\s+[\\w-]+){0,3}\\s+(?:not included|not supplied|missing|excluded)\\b`,
    "i"
  );
  return negativeBefore.test(value) || negativeAfter.test(value) ? false : true;
}

function getListingData() {
  if (!isListingPage()) return null;
  const scope = extractScopeOfDelivery();
  const listingUrl = new URL(location.href);
  listingUrl.hash = "";
  return {
    brand: extractBrand(),
    model: extractModel(),
    refNumber: extractRefNumber(),
    price: extractPrice(),
    scope,
    boxIncluded: extractIncludedStatus(scope, "box"),
    papersIncluded: extractIncludedStatus(scope, "papers"),
    url: listingUrl.toString(),
  };
}

function reportListingToOpener() {
  const requestId = new URLSearchParams(location.hash.slice(1)).get("wristby_import");
  if (!requestId || !window.opener) return;

  const data = getListingData();
  const scope = data?.scope === "Not specified" ? "" : data?.scope || "";
  const result = {
    brand: data?.brand || "",
    model: data?.model || "",
    reference: data?.refNumber || "",
    priceText: data?.price || "",
    scopeOfDelivery: scope,
    boxIncluded: data?.boxIncluded ?? null,
    papersIncluded: data?.papersIncluded ?? null,
    scrapeStatus: "failed",
    scrapeError: null,
  };
  const capturedFields = [
    result.brand,
    result.model,
    result.reference,
    result.priceText,
    result.scopeOfDelivery,
  ].filter(Boolean).length;

  result.scrapeStatus = capturedFields === 5
    ? "success"
    : capturedFields > 0
      ? "partial"
      : "failed";
  if (result.scrapeStatus === "partial") {
    result.scrapeError = "Some details were not found on the visible listing. Review and complete the fields before saving.";
  } else if (result.scrapeStatus === "failed") {
    result.scrapeError = "The listing details could not be read from this page.";
  }

  window.opener.postMessage({
    source: "wristby-sniper",
    type: "chrono24-listing-import",
    requestId,
    result,
  }, "*");

  // The request marker is only needed for the one-time handoff.
  history.replaceState(history.state, "", `${location.pathname}${location.search}`);
}

/* ── Extract all visible listing cards from search results ───────── */

function getSearchResultListings() {
  function isListingHref(href) {
    if (!href || !href.includes("chrono24.com")) return false;
    if (/\/search\/|\/index\.htm/.test(href)) return false;
    return /-id\d{5,}\.htm/.test(href) || /\/[a-z0-9-]+\/[a-z0-9-]+-\d{5,}\.htm/.test(href);
  }

  // Collect card anchors using specific → broad selector strategy
  let anchors = [];
  const specificSelectors = [
    "a.rbt-article-tile",
    "a[data-testid='listing-card']",
    "a.article-card",
    "a.js-article-card",
  ];
  for (const sel of specificSelectors) {
    const found = Array.from(document.querySelectorAll(sel)).filter(a => isListingHref(a.href));
    if (found.length > 0) { anchors = found; break; }
  }
  if (anchors.length === 0) {
    const containers = [
      "[class*='article-list']", "[class*='watch-list']", "[class*='result-list']",
      "[class*='listing-list']", "main",
    ];
    for (const csel of containers) {
      const c = document.querySelector(csel);
      if (!c) continue;
      const links = Array.from(c.querySelectorAll("a[href]")).filter(a => isListingHref(a.href));
      if (links.length > 0) { anchors = links; break; }
    }
  }

  // De-duplicate by URL and filter out hidden/template elements
  const seen = new Set();
  anchors = anchors.filter(a => {
    if (seen.has(a.href)) return false;
    seen.add(a.href);
    // Skip elements that aren't visible in the layout
    if (a.getClientRects().length === 0) return false;
    const style = window.getComputedStyle(a);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return false;
    return true;
  });

  const results = [];
  for (const anchor of anchors.slice(0, 20)) {
    // Title
    let title = null;
    const titleEl = anchor.querySelector(
      ".rbt-article-title, .article-title, [class*='article-title'], [class*='listing-title'], h3, h2"
    );
    if (titleEl) title = titleEl.textContent.trim().replace(/\s+/g, " ");
    if (!title) {
      const texts = Array.from(anchor.querySelectorAll("span, div, p"))
        .filter(el => !el.querySelector("span, div, p"))
        .map(el => el.textContent.trim())
        .filter(t => t.length > 5 && t.length < 80);
      if (texts.length) title = texts[0];
    }
    if (!title) title = "Watch listing";

    // Price — look for the main price element, not shipping/add-ons
    let price = null;
    const priceEl = anchor.querySelector(
      "[class*='article-price'], [class*='articlePrice'], [class*='price--main'], " +
      "[class*='price--current'], [class*='main-price'], [class*='mainPrice']"
    );
    if (priceEl) price = priceEl.textContent.trim().replace(/\s+/g, " ");
    if (!price) {
      const allEls = anchor.querySelectorAll("span, div, strong");
      for (const el of allEls) {
        const t = el.textContent.trim();
        if (/^[€$£¥][\d,. ]+$/.test(t) || /^[\d,.]+\s*(USD|EUR|GBP|CHF)/.test(t)) {
          price = t; break;
        }
      }
    }

    // Ref number — may appear as a subtitle element
    let ref = null;
    const subtitleEl = anchor.querySelector(
      ".rbt-article-subtype, [class*='subtype'], [class*='reference'], [class*='article-ref']"
    );
    if (subtitleEl) {
      const t = subtitleEl.textContent.trim();
      if (/^[A-Z0-9][A-Z0-9.\-\/]{2,14}$/.test(t)) ref = t;
    }
    if (!ref) {
      // Scan leaf text nodes for ref-like patterns
      const allEls = anchor.querySelectorAll("span, p");
      for (const el of allEls) {
        if (el.querySelector("span, p")) continue; // skip non-leaf
        const t = el.textContent.trim();
        if (/^[A-Z0-9][A-Z0-9.\-\/]{2,14}$/.test(t)) { ref = t; break; }
      }
    }

    results.push({ url: anchor.href, title, price, ref });
  }

  return results;
}

/* ── Extract cheapest listing from search results ─────────────────── */

function getFirstListingUrl() {
  // Various card/result link selectors used by Chrono24
  const selectors = [
    "a.rbt-article-tile",
    "a[data-testid='listing-card']",
    ".rbt-watch-list .rbt-article-card a",
    ".article-card a",
    ".js-article-card a",
    "[class*='article-list'] a[href*='/p/']",
    "a[href*='.htm'][href*='chrono24']",
    "article a",
    ".rbt-watch-tile a",
    ".product-tile a",
  ];

  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (el && el.href && el.href.includes("chrono24.com")) return el.href;
  }

  // Generic: find first <a> whose href points to a product detail page
  const links = document.querySelectorAll("a[href]");
  for (const link of links) {
    const href = link.href;
    if (
      href.includes("chrono24.com") &&
      !href.includes("/search/") &&
      /[0-9]{5,}\.htm/.test(href)
    ) {
      return href;
    }
  }

  return null;
}

/* ── W-badge helpers ──────────────────────────────────────────────── */

function escWp(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Mirror of popup.js parsePrice — handles European vs US number formats
function parseWpPrice(str) {
  if (!str) return null;
  const numStr = str.replace(/[^\d.,]/g, "");
  if (!numStr) return null;
  const lastDot   = numStr.lastIndexOf(".");
  const lastComma = numStr.lastIndexOf(",");
  let normalized;
  if (lastDot > -1 && lastComma > -1) {
    normalized = lastDot > lastComma
      ? numStr.replace(/,/g, "")
      : numStr.replace(/\./g, "").replace(",", ".");
  } else if (lastComma > -1) {
    const afterComma = numStr.slice(lastComma + 1);
    normalized = afterComma.length === 3 ? numStr.replace(/,/g, "") : numStr.replace(",", ".");
  } else if (lastDot > -1) {
    const afterDot = numStr.slice(lastDot + 1);
    normalized = afterDot.length === 3 ? numStr.replace(/\./g, "") : numStr;
  } else {
    normalized = numStr;
  }
  const num = parseFloat(normalized);
  return isNaN(num) ? null : num;
}

// Compute the spread between the current listing price and the EU floor price.
// Only compares when both prices share the same currency symbol.
// Returns { pct, label, cls } or null if comparison isn't meaningful.
function calcSpread(listingPriceStr, floorPriceStr) {
  if (!listingPriceStr || !floorPriceStr) return null;
  const getCur = s => { const m = s.match(/[€$£¥]|CHF|USD|EUR|GBP/); return m ? m[0] : ""; };
  if (getCur(listingPriceStr) !== getCur(floorPriceStr)) return null;
  const lv = parseWpPrice(listingPriceStr);
  const fv = parseWpPrice(floorPriceStr);
  if (!lv || !fv || fv === 0) return null;
  const pct = Math.round(((lv - fv) / fv) * 100);
  let label, cls;
  if      (pct <= -5)  { label = `${Math.abs(pct)}% below EU floor`; cls = "wp-spread-green"; }
  else if (pct <=  5)  { label = "At EU floor";                        cls = "wp-spread-amber"; }
  else if (pct <= 20)  { label = `+${pct}% over EU floor`;             cls = "wp-spread-amber"; }
  else if (pct <= 35)  { label = `+${pct}% over EU floor`;             cls = "wp-spread-orange"; }
  else                  { label = `+${pct}% over EU floor`;             cls = "wp-spread-red"; }
  return { pct, label, cls };
}

// Target buy formula: (floor × 0.935 − shipping) × (1 − margin%)
// Returns formatted string, "—" when shipping exceeds proceeds, or null if unparseable.
function calcWpTarget(floorPriceStr, shippingFee, targetMarginPct) {
  const floorVal = parseWpPrice(floorPriceStr);
  if (!floorVal) return null;
  const netSell = floorVal * (1 - 0.065) - shippingFee;
  if (netSell <= 0) return "\u2014";
  const targetVal = netSell * (1 - targetMarginPct / 100);
  const currMatch = (floorPriceStr || "").match(/[€$£¥]|[A-Z]{2,3}/);
  const prefix = currMatch ? currMatch[0] + "\u00a0" : "";
  return prefix + Math.round(targetVal).toLocaleString();
}

// Extract title/price/ref from a single listing card anchor element.
// Shared by both injectWristbyBadges and getSearchResultListings.
function extractCardListing(anchor) {
  let title = null;
  const titleEl = anchor.querySelector(
    ".rbt-article-title, .article-title, [class*='article-title'], [class*='listing-title'], h3, h2"
  );
  if (titleEl) title = titleEl.textContent.trim().replace(/\s+/g, " ");
  if (!title) {
    const texts = Array.from(anchor.querySelectorAll("span, div, p"))
      .filter(el => !el.querySelector("span, div, p"))
      .map(el => el.textContent.trim())
      .filter(t => t.length > 5 && t.length < 80);
    if (texts.length) title = texts[0];
  }
  if (!title) title = "Watch listing";

  let price = null;
  const priceEl = anchor.querySelector(
    "[class*='article-price'], [class*='articlePrice'], [class*='price--main'], " +
    "[class*='price--current'], [class*='main-price'], [class*='mainPrice']"
  );
  if (priceEl) price = priceEl.textContent.trim().replace(/\s+/g, " ");
  if (!price) {
    for (const el of anchor.querySelectorAll("span, div, strong")) {
      const t = el.textContent.trim();
      if (/^[€$£¥][\d,. ]+$/.test(t) || /^[\d,.]+\s*(USD|EUR|GBP|CHF)/.test(t)) {
        price = t; break;
      }
    }
  }

  let ref = null;
  const subtitleEl = anchor.querySelector(
    ".rbt-article-subtype, [class*='subtype'], [class*='reference'], [class*='article-ref']"
  );
  if (subtitleEl) {
    const t = subtitleEl.textContent.trim();
    if (/^[A-Z0-9][A-Z0-9.\-/]{2,14}$/.test(t)) ref = t;
  }
  if (!ref) {
    for (const el of anchor.querySelectorAll("span, p")) {
      if (el.querySelector("span, p")) continue;
      const t = el.textContent.trim();
      if (/^[A-Z0-9][A-Z0-9.\-/]{2,14}$/.test(t)) { ref = t; break; }
    }
  }

  return { url: anchor.href, title, price, ref };
}

/* ── W-badge injection ────────────────────────────────────────────── */

function injectWristbyStyles() {
  if (document.getElementById("wristby-styles")) return;
  const style = document.createElement("style");
  style.id = "wristby-styles";
  style.textContent = `
    .wristby-w-btn {
      display: inline-flex; align-items: center; justify-content: center;
      vertical-align: middle; margin-left: 6px; flex-shrink: 0;
      width: 22px; height: 22px;
      background: #c9a96e; color: #1a1a1a; border: none; border-radius: 4px;
      font-size: 11px; font-weight: 800;
      font-family: Georgia, 'Times New Roman', serif;
      cursor: pointer;
      box-shadow: 0 1px 4px rgba(0,0,0,0.4);
      transition: background 0.15s, transform 0.1s;
      line-height: 1; padding: 0; pointer-events: auto; position: static;
    }
    .wristby-w-btn:hover { background: #ddc07f; transform: scale(1.08); }
    .wristby-w-btn:active { transform: scale(0.94); }

    #wristby-panel {
      position: fixed; bottom: 20px; right: 20px; z-index: 2147483647;
      width: 440px; max-width: calc(100vw - 40px);
      background: #1a1a1a; border: 1px solid rgba(201,169,110,0.45);
      border-radius: 12px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif;
      font-size: 13px; color: #e8e8e8;
      box-shadow: 0 16px 48px rgba(0,0,0,0.75); overflow: hidden;
    }
    #wristby-panel .wp-header {
      display: flex; align-items: flex-start; justify-content: space-between;
      padding: 11px 14px 10px; background: #111;
      border-bottom: 1px solid #252525; gap: 10px;
    }
    #wristby-panel .wp-header-info { flex: 1; min-width: 0; }
    #wristby-panel .wp-title {
      font-weight: 600; font-size: 13px; color: #e8e8e8;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.35;
    }
    #wristby-panel .wp-price {
      font-size: 11px; color: #c9a96e; margin-top: 3px; font-weight: 500;
      opacity: 0.85;
    }
    #wristby-panel .wp-header-btns {
      display: flex; align-items: center; gap: 2px; flex-shrink: 0;
    }
    #wristby-panel .wp-minimize,
    #wristby-panel .wp-close {
      background: none; border: none; color: #555;
      font-size: 20px; line-height: 1; cursor: pointer; padding: 0 4px;
      transition: color 0.15s;
    }
    #wristby-panel .wp-minimize:hover,
    #wristby-panel .wp-close:hover { color: #ccc; }
    #wristby-panel .wp-minimize { font-size: 18px; }
    #wristby-panel.wp-minimized .wp-body { display: none; }
    #wristby-panel .wp-mini-summary {
      display: none; font-size: 12px; font-weight: 600;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      max-width: 220px; margin-right: 6px; line-height: 1.35; align-self: center;
    }
    #wristby-panel .wp-mini-summary .wms-eu  { color: #c9a96e; }
    #wristby-panel .wp-mini-summary .wms-buy { color: #a88848; }
    #wristby-panel.wp-minimized .wp-mini-summary { display: block; }
    #wristby-panel .wp-body { padding: 12px 14px 14px; }
    #wristby-panel .wp-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    #wristby-panel .wp-col {
      background: #222; border: 1px solid #2d2d2d; border-radius: 8px;
      padding: 12px 14px;
    }
    #wristby-panel .wp-col-label {
      font-size: 9px; font-weight: 800; color: #c9a96e;
      text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 10px;
    }
    #wristby-panel .wp-floor-price {
      font-size: 20px; font-weight: 700; color: #f0f0f0;
      letter-spacing: -0.01em; line-height: 1; margin-bottom: 8px;
    }
    #wristby-panel .wp-scope {
      font-size: 11px; color: #888; margin-bottom: 10px;
      line-height: 1.4; word-break: break-word;
    }
    #wristby-panel .wp-divider {
      border: none; border-top: 1px solid #2d2d2d; margin: 0 0 10px;
    }
    #wristby-panel .wp-target-block {
      background: rgba(201,169,110,0.08); border: 1px solid rgba(201,169,110,0.22);
      border-radius: 6px; padding: 8px 10px; margin-bottom: 10px;
    }
    #wristby-panel .wp-target-label {
      font-size: 9px; font-weight: 800; color: #c9a96e;
      text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 3px;
    }
    #wristby-panel .wp-target-val {
      font-size: 18px; font-weight: 700; color: #c9a96e; line-height: 1;
    }
    #wristby-panel .wp-link {
      display: inline-block; font-size: 11px; color: #c9a96e;
      text-decoration: none; opacity: 0.75; transition: opacity 0.15s;
    }
    #wristby-panel .wp-link:hover { opacity: 1; text-decoration: underline; }
    #wristby-panel .wp-spinner {
      width: 20px; height: 20px; border: 2px solid #333; border-top-color: #c9a96e;
      border-radius: 50%; animation: wristby-spin 0.75s linear infinite;
      margin: 18px auto;
    }
    @keyframes wristby-spin { to { transform: rotate(360deg); } }
    #wristby-panel .wp-error {
      font-size: 12px; color: #e07070; line-height: 1.5; padding: 4px 0;
    }
    #wristby-panel .wp-no-results { font-size: 12px; color: #666; padding: 4px 0; }
    #wristby-panel .wp-spread {
      display: inline-block; font-size: 11px; font-weight: 700;
      padding: 2px 7px; border-radius: 4px; margin-bottom: 8px; line-height: 1.4;
    }
    #wristby-panel .wp-spread-green  { background: rgba(80,200,100,0.12); color: #70c080; }
    #wristby-panel .wp-spread-amber  { background: rgba(201,169,110,0.14); color: #c9a96e; }
    #wristby-panel .wp-spread-orange { background: rgba(220,140,60,0.15); color: #e09040; }
    #wristby-panel .wp-spread-red    { background: rgba(220,80,80,0.14); color: #e07070; }

    .wristby-detail-btn {
      display: inline-flex; align-items: center; gap: 6px;
      background: #c9a96e; color: #1a1a1a; border: none; border-radius: 6px;
      font-size: 13px; font-weight: 700;
      font-family: Georgia, 'Times New Roman', serif;
      cursor: pointer; padding: 7px 14px; margin-top: 10px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.3);
      transition: background 0.15s, transform 0.1s;
      line-height: 1;
    }
    .wristby-detail-btn:hover { background: #ddc07f; transform: scale(1.02); }
    .wristby-detail-btn:active { transform: scale(0.97); }

    #wristby-age-badge {
      display: inline-flex; align-items: center; gap: 5px;
      background: rgba(201,169,110,0.10); border: 1px solid rgba(201,169,110,0.28);
      border-radius: 20px; padding: 3px 11px; margin-top: 8px;
      font-size: 12px; font-weight: 600; color: #c9a96e;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif;
      cursor: default; user-select: none; line-height: 1.5;
    }
    #wristby-age-badge .wab-icon { font-style: normal; }

    #wristby-sold-btn {
      display: inline-flex; align-items: center; gap: 5px;
      background: rgba(201,169,110,0.10); border: 1px solid rgba(201,169,110,0.28);
      border-radius: 20px; padding: 3px 11px; margin-top: 8px;
      font-size: 12px; font-weight: 600; color: #c9a96e;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif;
      cursor: pointer; user-select: none; line-height: 1.5; outline: none;
    }
    #wristby-sold-btn:hover { background: rgba(201,169,110,0.20); }
  `;
  document.head.appendChild(style);
}

// Shared href validator (same logic as getSearchResultListings)
function isWristbyListingHref(href) {
  if (!href || !href.includes("chrono24.com")) return false;
  if (/\/search\/|\/index\.htm/.test(href)) return false;
  return /-id\d{5,}\.htm/.test(href) || /\/[a-z0-9-]+\/[a-z0-9-]+-\d{5,}\.htm/.test(href);
}

// Inject W badges onto every visible listing card on the current page.
// Idempotent — all anchors sharing a listing URL are marked on the first pass.
function injectWristbyBadges() {
  let allAnchors = [];

  // Specific selectors ordered by priority — wt-listing-item-link is the
  // confirmed Chrono24 class from DevTools inspection.
  const specificSelectors = [
    "a.wt-listing-item-link",
    "a.rbt-article-tile",
    "a[data-testid='listing-card']",
    "a.article-card",
    "a.js-article-card",
  ];
  for (const sel of specificSelectors) {
    const found = Array.from(document.querySelectorAll(sel))
      .filter(a => isWristbyListingHref(a.href));
    if (found.length > 0) { allAnchors = found; break; }
  }
  if (allAnchors.length === 0) {
    for (const csel of ["[class*='listing-list']","[class*='article-list']","[class*='result-list']","main"]) {
      const c = document.querySelector(csel);
      if (!c) continue;
      const links = Array.from(c.querySelectorAll("a[href]"))
        .filter(a => isWristbyListingHref(a.href));
      if (links.length > 0) { allAnchors = links; break; }
    }
  }

  // Deduplicate by URL — keep the anchor with the most text content
  // in case multiple anchors share the same listing href.
  const byUrl = new Map();
  for (const a of allAnchors) {
    if (a.dataset.wristbyInjected) continue;
    const len = a.textContent.trim().length;
    if (!byUrl.has(a.href) || len > byUrl.get(a.href).textContent.trim().length) {
      byUrl.set(a.href, a);
    }
  }

  // Mark ALL found anchors as processed before injection to prevent
  // MutationObserver re-runs from double-injecting.
  for (const a of allAnchors) a.dataset.wristbyInjected = "1";

  // p.text-bold matches Chrono24's confirmed title paragraph class.
  // The broader selectors serve as fallbacks for other layouts.
  const TITLE_SEL =
    "p.text-bold, " +
    ".rbt-article-title, .article-title, [class*='article-title'], " +
    "[class*='listing-title'], h3, h2";

  for (const anchor of byUrl.values()) {
    const listing = extractCardListing(anchor);
    const btn = document.createElement("button");
    btn.className = "wristby-w-btn";
    btn.textContent = "W";
    btn.title = "Wristby: find floor prices";
    btn.addEventListener("click", e => {
      e.stopPropagation();
      e.preventDefault();
      openWristbyPanel(listing);
    });

    // 1. Search inside the anchor first.
    let titleEl = anchor.querySelector(TITLE_SEL);

    // 2. If not found, walk up to the card container and search from there
    //    (handles layouts where the title sits outside the anchor).
    if (!titleEl) {
      const card = anchor.closest(
        "article, li, [class*='listing-item'], [class*='article-item'], [class*='card-item']"
      );
      if (card) titleEl = card.querySelector(TITLE_SEL);
    }

    if (titleEl) {
      // Chrono24's title <p> uses text-ellipsis (overflow:hidden, white-space:nowrap).
      // Override inline so the W badge is never clipped.
      titleEl.style.overflow = "visible";
      titleEl.style.whiteSpace = "normal";
      titleEl.style.display = "inline-flex";
      titleEl.style.alignItems = "center";
      titleEl.style.gap = "5px";
      titleEl.appendChild(btn);
    } else {
      // Last resort: insert after the anchor (never inside the image area).
      anchor.insertAdjacentElement("afterend", btn);
    }
  }
}

// Each openWristbyPanel call gets a unique generation; stale async results are discarded.
let _wpGeneration = 0;

// Open (or reset) the floating comp panel for a given listing card.
function openWristbyPanel(listing) {
  injectWristbyStyles();
  const myGeneration = ++_wpGeneration;

  let panel = document.getElementById("wristby-panel");
  if (!panel) {
    panel = document.createElement("div");
    panel.id = "wristby-panel";
    document.body.appendChild(panel);
  }

  panel.innerHTML = `
    <div class="wp-header">
      <div class="wp-header-info">
        <div class="wp-title">${escWp(listing.title || "Watch listing")}</div>
        ${listing.price ? `<div class="wp-price">${escWp(listing.price)}</div>` : ""}
      </div>
      <div class="wp-mini-summary"></div>
      <div class="wp-header-btns">
        <button class="wp-minimize" aria-label="Minimize">\u2212</button>
        <button class="wp-close" aria-label="Close">\u00d7</button>
      </div>
    </div>
    <div class="wp-body">
      <div class="wp-cols">
        <div class="wp-col" id="wristby-col-global">
          <div class="wp-col-label">Global Floor</div>
          <div class="wp-spinner"></div>
        </div>
        <div class="wp-col" id="wristby-col-eu">
          <div class="wp-col-label">EU Floor</div>
          <div class="wp-spinner"></div>
        </div>
      </div>
    </div>
  `;

  panel.querySelector(".wp-close").addEventListener("click", () => panel.remove());
  panel.querySelector(".wp-minimize").addEventListener("click", () => {
    const minimized = panel.classList.toggle("wp-minimized");
    panel.querySelector(".wp-minimize").textContent = minimized ? "\u002b" : "\u2212";
  });

  // Read settings then fire both comp lookups in parallel
  chrome.storage.local.get(["targetMarginPct", "shippingFee"], stored => {
    const margin   = typeof stored.targetMarginPct === "number" ? stored.targetMarginPct : 15;
    const shipping = typeof stored.shippingFee     === "number" ? stored.shippingFee     : 0;

    function fillCol(colId, result, label) {
      const col = document.getElementById(colId);
      if (!col) return;
      if (!result || !result.success) {
        const errText = (result && result.error) || "No listings found.";
        const cls = (result && result.noListings && !result.scrapeWarning)
          ? "wp-no-results" : "wp-error";
        col.innerHTML = `
          <div class="wp-col-label">${label} Floor</div>
          <div class="${cls}">${escWp(errText)}</div>`;
        return;
      }
      const targetStr = calcWpTarget(result.price || "", shipping, margin);
      const targetBlock = targetStr ? `
        <hr class="wp-divider">
        <div class="wp-target-block">
          <div class="wp-target-label">Target Buy</div>
          <div class="wp-target-val">${escWp(targetStr)}</div>
        </div>` : "";
      const scope = result.scope || "Not specified";
      col.innerHTML = `
        <div class="wp-col-label">${label} Floor</div>
        <div class="wp-floor-price">${escWp(result.price || "N/A")}</div>
        <div class="wp-scope">${escWp(scope)}</div>
        ${targetBlock}
        <a class="wp-link" href="${escWp(result.url || "#")}" target="_blank">View listing \u2192</a>`;
    }

    Promise.allSettled([
      chrome.runtime.sendMessage({
        action: "findFloorFromListingUrl",
        listingUrl: listing.url,
        type: "global",
        refHint: listing.ref || null,
      }),
      chrome.runtime.sendMessage({
        action: "findFloorFromListingUrl",
        listingUrl: listing.url,
        type: "eu",
        refHint: listing.ref || null,
      }),
    ]).then(([globalSettled, euSettled]) => {
      // Discard results if the panel was replaced by a newer lookup
      if (_wpGeneration !== myGeneration) return;
      const toResult = s =>
        s.status === "fulfilled"
          ? s.value
          : { success: false, error: s.reason?.message || "Error" };
      fillCol("wristby-col-global", toResult(globalSettled), "Global");
      const euResult = toResult(euSettled);
      fillCol("wristby-col-eu", euResult, "EU");

      // Spread indicator: how far is this listing's price from the EU floor?
      const spread = calcSpread(listing.price, euResult.price);
      if (spread) {
        const floorEl = panel.querySelector("#wristby-col-eu .wp-floor-price");
        if (floorEl) {
          const el = document.createElement("div");
          el.className = `wp-spread ${spread.cls}`;
          el.textContent = spread.label;
          floorEl.insertAdjacentElement("afterend", el);
        }
      }

      // Populate the minimized-header summary with EU floor + target buy
      if (euResult.success && euResult.price) {
        const targetStr = calcWpTarget(euResult.price, shipping, margin);
        const summary   = panel.querySelector(".wp-mini-summary");
        if (summary) {
          const euSpan  = `<span class="wms-eu">EU ${escWp(euResult.price)}</span>`;
          const buySpan = targetStr
            ? ` <span class="wms-buy">\u00b7 Buy \u2264 ${escWp(targetStr)}</span>`
            : "";
          summary.innerHTML = euSpan + buySpan;
        }
      }
    });
  });
}

// Selectors used to find the price anchor on a detail page (ordered by specificity).
const _DETAIL_PRICE_SELECTORS = [
  "[data-qa='price']",
  "[itemprop='price']",
  ".rbt-article-price",
  ".article-price",
  "#article-price",
  "[class*='price--main']",
  "[class*='price--current']",
  "[class*='mainPrice']",
  "[class*='price-section']",
  "[itemprop='offers']",
  ".rbt-article-header",
  "h1",
];

// Inject a "W Find Comps" button near the price section on a listing detail page.
// Idempotent — bails if the button is already present.
// If the price element isn't in the DOM yet (late hydration), a MutationObserver
// retries up to ~3 s before falling back to document.body.
function injectListingPageButton() {
  if (!isListingPage()) return;
  if (document.getElementById("wristby-detail-btn")) return;

  injectWristbyStyles();

  const ref   = extractRefNumber();
  const price = extractPrice();
  const title = document.querySelector("meta[property='og:title']")?.content ||
                document.title || "Watch listing";

  const listing = { url: location.href, title, price, ref };

  const btn = document.createElement("button");
  btn.id        = "wristby-detail-btn";
  btn.className = "wristby-detail-btn";
  btn.textContent = "W";
  btn.title = "Wristby: find floor prices for this reference";
  btn.addEventListener("click", () => openWristbyPanel(listing));

  function placeButton() {
    if (document.getElementById("wristby-detail-btn")) return true; // already placed
    const anchor = queryAny(_DETAIL_PRICE_SELECTORS);
    if (anchor) {
      anchor.insertAdjacentElement("afterend", btn);
      return true;
    }
    return false;
  }

  // Try immediately first
  if (placeButton()) return;

  // Price DOM not ready yet — observe and retry for up to ~3 s
  const deadline = Date.now() + 3000;
  const retryObserver = new MutationObserver(() => {
    if (Date.now() > deadline || placeButton()) {
      retryObserver.disconnect();
      // Final fallback: attach to body if still unplaced after timeout
      if (!document.getElementById("wristby-detail-btn")) {
        document.body.appendChild(btn);
      }
    }
  });
  retryObserver.observe(document.body, { childList: true, subtree: true });
}

/* ── Listing age badge ────────────────────────────────────────────── */

// Parse a variety of date formats Chrono24 might use and return a Date,
// or null if the string cannot be meaningfully parsed.
function _parseListingDate(raw) {
  if (!raw) return null;
  const s = raw.trim();

  // ISO / datetime attribute  e.g. "2024-03-15" or "2024-03-15T10:00:00Z"
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const d = new Date(s);
    if (!isNaN(d)) return d;
  }

  // "15 January 2025" / "January 15, 2025" / "15 Jan 2025" / "Jan 15, 2025"
  const monthNames = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|" +
    "january|february|march|april|june|july|august|september|october|november|december";
  const dmyRe = new RegExp(`^(\\d{1,2})\\s+(${monthNames})\\.?\\s+(\\d{4})$`, "i");
  const mdyRe = new RegExp(`^(${monthNames})\\.?\\s+(\\d{1,2}),?\\s+(\\d{4})$`, "i");
  if (dmyRe.test(s) || mdyRe.test(s)) {
    const d = new Date(s);
    if (!isNaN(d)) return d;
  }

  // "MM/DD/YYYY" or "DD.MM.YYYY"
  const slashRe = /^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})$/;
  const m = slashRe.exec(s);
  if (m) {
    // Try both D/M/Y and M/D/Y — pick whichever makes a valid date where month ≤ 12
    const [, a, b, y] = m;
    const d1 = new Date(`${y}-${b.padStart(2,"0")}-${a.padStart(2,"0")}`); // d/m/y
    const d2 = new Date(`${y}-${a.padStart(2,"0")}-${b.padStart(2,"0")}`); // m/d/y
    if (!isNaN(d1) && d1 <= new Date()) return d1;
    if (!isNaN(d2) && d2 <= new Date()) return d2;
  }

  return null;
}

// Convert a raw "listed since" string into a human-readable elapsed-time string.
// Returns null if the age cannot be determined.
function formatListingAge(raw) {
  if (!raw) return null;
  const s = raw.trim();

  // If Chrono24 already shows a relative string, use it — but ensure the
  // label starts with "Listed " so the badge is self-explanatory in context.
  if (/\d+\s+(day|week|month|year)s?\s+ago/i.test(s)) {
    return /^listed\s+/i.test(s) ? s : `Listed ${s}`;
  }

  // Try to parse as an absolute date.
  const date = _parseListingDate(s);
  if (!date || date > new Date()) return null;

  const days = Math.floor((Date.now() - date.getTime()) / 86400000);
  if (days < 1)  return "Listed today";
  if (days === 1) return "Listed 1 day ago";
  if (days < 7)  return `Listed ${days} days ago`;
  const weeks = Math.floor(days / 7);
  if (days < 31) return weeks === 1 ? "Listed 1 week ago" : `Listed ${weeks} weeks ago`;
  const months = Math.floor(days / 30.44);
  if (days < 365) return months === 1 ? "Listed 1 month ago" : `Listed ${months} months ago`;
  const years = Math.floor(days / 365.25);
  return years === 1 ? "Listed 1 year ago" : `Listed ${years} years ago`;
}

// Read the "listed since" date from the listing page DOM.
// Returns the raw string (date or relative) or null if not found.
// Tries four progressively broader strategies.
function extractListedSince() {
  // Keywords in English + German (Chrono24 is a German platform)
  const labelRe = /listed|since|online|available|uploaded|seit|angeboten|eingestellt|erstellt/i;
  const relRe   = /\b(\d+)\s+(Tag|Woche|Monat|Jahr|day|week|month|year)e?n?\s+(ago|her)\b/i;

  // 1. JSON-LD: datePosted / datePublished / dateCreated / availabilityStarts
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const walk = obj => {
        if (!obj || typeof obj !== "object") return null;
        for (const key of ["datePosted", "datePublished", "dateCreated", "availabilityStarts"]) {
          if (typeof obj[key] === "string" && obj[key]) return obj[key];
        }
        if (Array.isArray(obj["@graph"])) {
          for (const item of obj["@graph"]) { const v = walk(item); if (v) return v; }
        }
        return null;
      };
      const val = walk(JSON.parse(script.textContent));
      if (val) return val;
    } catch (_) {}
  }

  // 2. <time> element near a label that mentions "listed" / "online" / "seit" etc.
  for (const time of document.querySelectorAll("time")) {
    const dt     = time.getAttribute("datetime") || "";
    const parent = time.closest("dt, th, li, div, p, span, td, tr");
    const label  = (parent?.previousElementSibling || parent)?.textContent || "";
    if (labelRe.test(label + time.textContent)) {
      return dt || time.textContent.trim() || null;
    }
  }

  // 3. Label → adjacent value scan (dt/th/td pattern; English + German labels)
  const labelEls = document.querySelectorAll(
    "dt, th, .rbt-article-info-label, [class*='label'], [class*='key'], " +
    "[class*='spec-name'], [class*='detail-label'], td:first-child, " +
    "[class*='info-label'], [class*='listing-label'], [class*='prop-name']"
  );
  for (const el of labelEls) {
    const t = textOf(el);
    if (!t || !labelRe.test(t)) continue;
    const sibling = el.nextElementSibling ||
                    el.parentElement?.nextElementSibling?.querySelector(
                      "dd, td, time, [class*='value'], [class*='detail-value'], [class*='prop-value']"
                    );
    if (!sibling) continue;
    const timeEl = sibling.querySelector("time");
    const val = (timeEl?.getAttribute("datetime")) || textOf(sibling);
    if (val && val.length < 50) return val;
  }

  // 4. Broad sweep: scan listing-info sections for any relative date text.
  //    Covers cases where Chrono24 renders "3 months ago" as plain text
  //    without semantic markup.
  const infoSections = document.querySelectorAll(
    "main, article, [class*='article'], [class*='listing'], [class*='detail'], " +
    "[class*='watch-info'], [class*='item-info'], [class*='specs'], aside"
  );
  for (const section of infoSections) {
    // Walk direct children to avoid matching giant text blobs
    for (const child of section.children) {
      const txt = child.textContent || "";
      if (txt.length > 400) continue; // skip large containers
      const m = relRe.exec(txt);
      if (m) return m[0];
    }
  }

  return null;
}

// Inject a small gold pill showing how long the listing has been on Chrono24.
// Idempotent — bails if already present or date cannot be determined.
// Retries both extraction AND placement for up to 8 s to handle late-rendering
// SPAs (extraction may succeed only after the page fully hydrates).
function injectListingAgeBadge() {
  if (!isListingPage()) return;
  if (document.getElementById("wristby-age-badge")) return;

  injectWristbyStyles();

  // Attempt to build and place the badge; returns true when done.
  function tryInject() {
    if (document.getElementById("wristby-age-badge")) return true;
    const raw   = extractListedSince();
    const label = formatListingAge(raw);
    if (!label) return false; // date not readable yet — keep retrying

    const badge = document.createElement("div");
    badge.id        = "wristby-age-badge";
    badge.innerHTML = `<em class="wab-icon">\u23F1</em>${escWp(label)}`;
    badge.title     = raw ? `Listed since: ${raw}` : label;

    // Prefer the W button as anchor so all three elements sit together.
    // Fall back to the first price element if W hasn't been placed yet.
    const wBtn   = document.getElementById("wristby-detail-btn");
    const anchor = wBtn || queryAny(_DETAIL_PRICE_SELECTORS);
    if (!anchor) return false;

    anchor.insertAdjacentElement("afterend", badge);
    return true;
  }

  if (tryInject()) return;

  // Retry via MutationObserver for up to 8 s (covers async page hydration)
  const deadline = Date.now() + 8000;
  const retryObserver = new MutationObserver(() => {
    if (document.getElementById("wristby-age-badge")) {
      retryObserver.disconnect();
      return;
    }
    if (Date.now() > deadline || tryInject()) {
      retryObserver.disconnect();
    }
  });
  retryObserver.observe(document.body, { childList: true, subtree: true });
}

/* ── Recently sold listings button ───────────────────────────────── */

// Build a Chrono24 search URL filtered to sold/archived listings for a ref.
// Opens WatchCharts price search for the ref number with EUR currency.
function buildWatchChartsUrl(refNumber) {
  const q = encodeURIComponent(refNumber);
  return `https://watchcharts.com/watches/search?q=${q}&currency=EUR`;
}

// Opens eBay completed/sold listings for brand + ref, sorted by most recent.
// LH_Complete=1 + LH_Sold=1 = "sold items" filter; _sop=13 = newest first.
function buildEbaySoldUrl(brand, refNumber) {
  const q = encodeURIComponent(`${brand} ${refNumber}`);
  return `https://www.ebay.com/sch/i.html?_nkw=${q}&LH_Complete=1&LH_Sold=1&_sop=13`;
}

// Extract the brand name from the Chrono24 listing URL path segment.
// e.g. https://www.chrono24.com/rolex/submariner--id123.htm → "Rolex"
function extractBrandFromUrl() {
  const slug = location.pathname.split("/")[1] || "";
  return slug ? slug.charAt(0).toUpperCase() + slug.slice(1) : "";
}

// Legacy alias kept in case any other code references it
function buildSoldUrl(refNumber) {
  return buildWatchChartsUrl(refNumber);
}

// Inject a "Sold ↗" pill link on the listing detail page that opens a new tab
// to WatchCharts with EUR pricing for the current reference number.
// Idempotent — bails if already present, not a listing page, or no ref found.
function injectSoldButton() {
  if (!isListingPage()) return;
  if (document.getElementById("wristby-sold-btn")) return;

  const ref = extractRefNumber();
  if (!ref) return;

  injectWristbyStyles();

  const brand = extractBrandFromUrl();

  const link = document.createElement("button");
  link.id          = "wristby-sold-btn";
  link.textContent = "Sold \u2197";
  link.title       = `Open ${ref} sold prices: WatchCharts (EUR) + eBay completed listings`;
  link.addEventListener("click", () => {
    window.open(buildWatchChartsUrl(ref),      "_blank", "noopener,noreferrer");
    window.open(buildEbaySoldUrl(brand, ref),  "_blank", "noopener,noreferrer");
  });

  function placeLink() {
    if (document.getElementById("wristby-sold-btn")) return true;
    // Prefer to sit after the age badge for natural visual grouping; fall back to
    // W button or the first price element we can find.
    const ageBadge = document.getElementById("wristby-age-badge");
    const wBtn     = document.getElementById("wristby-detail-btn");
    const anchor   = ageBadge || wBtn || queryAny(_DETAIL_PRICE_SELECTORS);
    if (anchor) {
      anchor.insertAdjacentElement("afterend", link);
      return true;
    }
    return false;
  }

  if (placeLink()) return;

  // DOM not ready — retry via observer (same pattern as the other injectors)
  const deadline = Date.now() + 3000;
  const retryObserver = new MutationObserver(() => {
    if (Date.now() > deadline || placeLink()) {
      retryObserver.disconnect();
    }
  });
  retryObserver.observe(document.body, { childList: true, subtree: true });
}

// Set up W badges + debounced MutationObserver on search results pages.
// Called once when the content script initialises (document_idle).
function initWristbyBadges() {
  if (!isSearchResultsPage()) return;
  injectWristbyStyles();
  injectWristbyBadges();

  let debounceTimer = null;
  const observer = new MutationObserver(() => {
    // Self-disconnect if the user has SPA-navigated to a non-search page
    if (!isSearchResultsPage()) {
      observer.disconnect();
      return;
    }
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(injectWristbyBadges, 250);
  });
  observer.observe(document.body, { childList: true, subtree: true });

  // Also disconnect on browser back/forward navigation (popstate)
  window.addEventListener("popstate", () => {
    if (!isSearchResultsPage()) observer.disconnect();
  });
}

/* ── Chat input detection ─────────────────────────────────────────── */

function hasChatInput() {
  // Check for textarea-based chat inputs (must match every selector injectMessage() can use)
  const textarea = queryAny([
    "textarea[name='message']",
    "textarea[placeholder*='message' i]",
    "textarea[placeholder*='write' i]",
    "textarea[placeholder*='type' i]",
    ".chat-input textarea",
    "[class*='chat'] textarea",
    "[class*='message'] textarea",
    "textarea",
  ]);
  if (textarea) return true;

  // Check for contenteditable chat inputs (must match every selector injectMessage() can use)
  const editable = queryAny([
    "[contenteditable='true'][class*='chat']",
    "[contenteditable='true'][class*='message']",
    "[contenteditable='true'][class*='input']",
    "[contenteditable='true']",
  ]);
  return !!editable;
}

/* ── Chat message injection ───────────────────────────────────────── */

function injectMessage(text) {
  // Try textarea first
  const textarea = queryAny([
    "textarea[name='message']",
    "textarea[placeholder*='message' i]",
    "textarea[placeholder*='write' i]",
    "textarea[placeholder*='type' i]",
    ".chat-input textarea",
    "[class*='chat'] textarea",
    "[class*='message'] textarea",
    "textarea",
  ]);

  if (textarea) {
    textarea.focus();
    const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype, "value"
    ).set;
    nativeInputValueSetter.call(textarea, text);
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    textarea.dispatchEvent(new Event("change", { bubbles: true }));
    return { success: true };
  }

  // Try contenteditable div
  const editable = queryAny([
    "[contenteditable='true'][class*='chat']",
    "[contenteditable='true'][class*='message']",
    "[contenteditable='true'][class*='input']",
    "[contenteditable='true']",
  ]);

  if (editable) {
    editable.focus();
    document.execCommand("selectAll");
    document.execCommand("insertText", false, text);
    editable.dispatchEvent(new Event("input", { bubbles: true }));
    return { success: true };
  }

  return { success: false, error: "No chat input found on this page." };
}

/* ── Message listener ─────────────────────────────────────────────── */

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.action === "hasChatInput") {
    sendResponse({ found: hasChatInput() });
    return true;
  }

  if (msg.action === "getListingData") {
    sendResponse(getListingData());
    return true;
  }

  if (msg.action === "getFirstListingUrl") {
    sendResponse({ url: getFirstListingUrl() });
    return true;
  }

  if (msg.action === "getSearchResultListings") {
    sendResponse(getSearchResultListings());
    return true;
  }

  if (msg.action === "extractListingData") {
    sendResponse(getListingData());
    return true;
  }

  if (msg.action === "injectMessage") {
    sendResponse(injectMessage(msg.text));
    return true;
  }
});

/* ── Initialise inline W badges ───────────────────────────────────── */

// content.js runs at document_idle, so the DOM is ready.
// Each init function is a no-op when its page type doesn't match.
initWristbyBadges();
reportListingToOpener();
injectListingPageButton();
injectListingAgeBadge();
injectSoldButton();
