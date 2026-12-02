/**
 * background.js — Wristby Sniper service worker
 * Handles market comp fetching by:
 *   1. Opening the search results page in a visible tab (for the user to keep).
 *   2. Reusing that same tab to extract the first listing URL — no duplicate tab.
 *   3. Opening that listing in a background tab.
 *   4. Extracting price + scope of delivery.
 *   5. Closing only the background listing tab and returning data to the popup.
 */

"use strict";

const EU_COUNTRY_IDS = [
  "AT","BE","BG","CY","CZ","DE","DK","EE","ES","FI","FR","GP",
  "GR","HR","HU","IE","IT","LT","LU","LV","MC","MQ","MT","NL",
  "PL","PT","RE","RO","SE","SI","SK"
];

function buildGlobalUrl(refNumber) {
  const q = encodeURIComponent(refNumber);
  return `https://www.chrono24.com/search/index.htm?dosearch=true&query=${q}&sortorder=1`;
}

function buildEuUrl(refNumber) {
  const q = encodeURIComponent(refNumber);
  const countryPart = EU_COUNTRY_IDS.map(c => `countryIds=${c}`).join("&");
  return `https://www.chrono24.com/search/index.htm?${countryPart}&currencyId=EUR&dosearch=true&maxAgeInDays=0&pageSize=60&query=${q}&redirectToSearchIndex=true&sortorder=1`;
}

/* ── Random human-like delay ─────────────────────────────────────── */

function randomDelay(minMs, maxMs) {
  const ms = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  return new Promise(resolve => setTimeout(resolve, ms));
}

/* ── Service-worker keep-alive ───────────────────────────────────── */
// MV3 service workers can be killed after ~30 s of perceived idleness.
// A self-connect port + setInterval keeps the event loop active for the
// entire duration of a comp lookup.

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== "wristby-ka") return;
  port.onMessage.addListener(() => {});
});

function keepAliveStart() {
  let port;
  try { port = chrome.runtime.connect({ name: "wristby-ka" }); } catch (_) { port = null; }
  const interval = setInterval(() => {
    try { if (port) port.postMessage("ping"); } catch (_) { clearInterval(interval); }
  }, 20000);
  return function release() {
    clearInterval(interval);
    try { if (port) port.disconnect(); } catch (_) {}
  };
}

/* ── Progress reporting to popup ─────────────────────────────────── */

function sendProgress(message) {
  chrome.runtime.sendMessage({ action: "progressUpdate", message }).catch(() => {});
}

/* ── Wait for a specific tab to finish loading ───────────────────── */

function waitForTabLoad(tabId, timeoutMs = 25000) {
  return new Promise((resolve, reject) => {
    // If tab is already complete, give the DOM a brief moment to settle
    chrome.tabs.get(tabId, tab => {
      if (chrome.runtime.lastError) {
        // Translate Chrome's internal "No tab with id: N" into a friendly message
        const raw = chrome.runtime.lastError.message || "";
        const msg = /no tab with id/i.test(raw)
          ? "The tab was closed before data could be read \u2014 please try again."
          : raw;
        return reject(new Error(msg));
      }
      if (tab.status === "complete") {
        setTimeout(resolve, 300);
        return;
      }

      const timer = setTimeout(() => {
        cleanup();
        reject(new Error("Tab took too long to load — check your internet connection and try again."));
      }, timeoutMs);

      function onUpdated(id, changeInfo) {
        if (id === tabId && changeInfo.status === "complete") {
          cleanup();
          setTimeout(resolve, 300);
        }
      }

      function onRemoved(id) {
        if (id === tabId) {
          cleanup();
          reject(new Error("The tab was closed before data could be read \u2014 please try again."));
        }
      }

      function cleanup() {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(onUpdated);
        chrome.tabs.onRemoved.removeListener(onRemoved);
      }

      chrome.tabs.onUpdated.addListener(onUpdated);
      chrome.tabs.onRemoved.addListener(onRemoved);
    });
  });
}

/* ── Execute script in a tab and return result ────────────────────── */

async function execScript(tabId, func) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func,
  });
  return results?.[0]?.result;
}

/* ── Content functions injected into tabs ─────────────────────────── */

// Injected into the search results tab — returns an object:
//   { url, noResults, scrapeWarning }
// url          — first listing URL found, or null
// noResults    — true when Chrono24 confirms zero results (not a scrape failure)
// scrapeWarning— true when the page looks like a valid Chrono24 search page
//                but no listing links could be found (layout may have changed)
function findFirstListingUrl() {
  // ── 1. Specific selectors (most reliable, but layout-dependent) ──────
  const selectors = [
    "a.rbt-article-tile",
    "a[data-testid='listing-card']",
    ".rbt-watch-list .rbt-article-card a",
    ".article-card a",
    ".js-article-card a",
    "article a",
    ".rbt-watch-tile a",
    ".product-tile a",
    // Broader class-name pattern fallbacks for future layouts
    "[class*='article'] a",
    "[class*='listing-card'] a",
    "[class*='watch-tile'] a",
    "[class*='product-card'] a",
    "[class*='search-result'] a",
  ];

  // Matches Chrono24 product-detail URLs specifically:
  //   - Classic numeric format:  /some-watch--id12345678.htm
  //   - Legacy 5-digit-only:     /something-12345.htm  (no path segment restrictions)
  // Explicitly excludes search, index, and category pages.
  function isListingHref(href) {
    if (!href || !href.includes("chrono24.com")) return false;
    // Must not be a search/index page
    if (/\/search\/|\/index\.htm/.test(href)) return false;
    // Prefer the canonical -idNNNNNNNN.htm signature (Chrono24 product detail)
    if (/-id\d{5,}\.htm/.test(href)) return true;
    // Broader 5-digit numeric .htm — only accept if there's also a path segment
    // that looks like a brand/model slug (not a bare category page)
    if (/\/[a-z0-9-]+\/[a-z0-9-]+-\d{5,}\.htm/.test(href)) return true;
    return false;
  }

  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (el && isListingHref(el.href)) {
      return { url: el.href, noResults: false, scrapeWarning: false };
    }
  }

  // ── 2. Generic fallback — prioritise anchors inside result containers ──
  // First, try known container patterns to avoid matching nav/header links.
  const containerSelectors = [
    "[class*='article']",
    "[class*='listing']",
    "[class*='search-result']",
    "[class*='result-list']",
    "[class*='watch-list']",
    "[class*='product-list']",
    "main",
  ];
  for (const csel of containerSelectors) {
    const container = document.querySelector(csel);
    if (!container) continue;
    const links = Array.from(container.querySelectorAll("a[href]"));
    for (const link of links) {
      if (isListingHref(link.href)) {
        return { url: link.href, noResults: false, scrapeWarning: false };
      }
    }
  }

  // Last resort — scan the entire document (still uses the strict matcher)
  const allLinks = Array.from(document.querySelectorAll("a[href]"));
  for (const link of allLinks) {
    if (isListingHref(link.href)) {
      return { url: link.href, noResults: false, scrapeWarning: false };
    }
  }

  // ── 3. No listing URL found — distinguish true empty vs broken scrape ──

  // Check for explicit "no results" indicators from Chrono24
  const noResultsBanner = document.querySelector(
    "[class*='no-result'], [class*='noResult'], [class*='empty-result']," +
    "[class*='emptyResult'], [class*='empty-state'], [class*='emptyState']," +
    "[data-qa*='no-result'], [data-testid*='no-result'], [data-testid*='empty']"
  );
  const bodyText = (document.body && document.body.innerText) || "";
  const noResultsTextPatterns = [
    /no\s+results?\s+found/i,
    /0\s+results?/i,
    /no\s+listings?\s+found/i,
    /no\s+watches?\s+found/i,
    /didn['']t\s+find\s+any/i,
    /sorry[,.]?\s+no\s+results?/i,
    /we\s+couldn['']t\s+find/i,
    /your\s+search\s+.*\s+no\s+results?/i,
  ];
  const confirmedNoResults =
    noResultsBanner !== null ||
    noResultsTextPatterns.some(re => re.test(bodyText));

  if (confirmedNoResults) {
    return { url: null, noResults: true, scrapeWarning: false };
  }

  // ── 4. Check for CAPTCHA / bot-challenge pages ────────────────────────
  //    hCaptcha, Cloudflare Turnstile/challenge, generic CAPTCHA widgets.
  const captchaSelectors = [
    // hCaptcha
    "iframe[src*='hcaptcha.com']",
    "[class*='h-captcha']",
    "[data-hcaptcha-widget-id]",
    // Cloudflare challenge / Turnstile
    "iframe[src*='challenges.cloudflare.com']",
    "[class*='cf-challenge']",
    "[id*='cf-challenge']",
    "[class*='cf-turnstile']",
    "[data-cf-turnstile]",
    // reCAPTCHA
    "iframe[src*='google.com/recaptcha']",
    ".g-recaptcha",
    // Generic challenge page indicators
    "[id='challenge-form']",
    "[id='challenge-running']",
    "[id='challenge-stage']",
  ];
  const hasCaptchaWidget = captchaSelectors.some(
    sel => document.querySelector(sel) !== null
  );

  if (!hasCaptchaWidget) {
    // Text-based detection as a fallback
    const captchaTextPatterns = [
      /verify\s+(you('re|are)\s+)?a?\s*human/i,
      /prove\s+you('re|are)\s+not\s+a\s+robot/i,
      /complete\s+the\s+(security\s+)?check/i,
      /attention\s+required.*cloudflare/i,
      /checking\s+your\s+browser/i,
      /enable\s+javascript\s+and\s+cookies/i,
      /ddos\s+protection\s+by\s+cloudflare/i,
    ];
    if (captchaTextPatterns.some(re => re.test(bodyText))) {
      return { url: null, noResults: false, scrapeWarning: false, captchaBlocked: true };
    }
  } else {
    return { url: null, noResults: false, scrapeWarning: false, captchaBlocked: true };
  }

  // ── 5. Check whether this looks like a real Chrono24 search page ──────
  //    If yes → likely a layout change (scrapeWarning).
  //    If no  → could be a redirect or error page.
  const pageTitle = (document.title || "").toLowerCase();
  const isLikelyChrono24 =
    pageTitle.includes("chrono24") ||
    document.querySelector("meta[property='og:site_name']")
      ?.getAttribute("content")?.toLowerCase().includes("chrono24") ||
    document.querySelector("[class*='rbt-'], [id*='rbt-'], [class*='c24-']") !== null ||
    document.querySelector("input[name='query'], input[name='dosearch']") !== null;

  return { url: null, noResults: false, scrapeWarning: isLikelyChrono24 };
}

// Injected into the listing detail tab — returns price, scope, and URL,
// or { captchaBlocked: true } when a CAPTCHA / challenge page is detected.
function extractListingDetails() {
  function textOf(el) { return el ? el.textContent.trim() : null; }
  function queryAny(sels) {
    for (const s of sels) { const e = document.querySelector(s); if (e) return e; }
    return null;
  }

  // ── CAPTCHA / bot-challenge detection ────────────────────────────────
  const captchaSelectors = [
    "iframe[src*='hcaptcha.com']",
    "[class*='h-captcha']",
    "[data-hcaptcha-widget-id]",
    "iframe[src*='challenges.cloudflare.com']",
    "[class*='cf-challenge']",
    "[id*='cf-challenge']",
    "[class*='cf-turnstile']",
    "[data-cf-turnstile]",
    "iframe[src*='google.com/recaptcha']",
    ".g-recaptcha",
    "[id='challenge-form']",
    "[id='challenge-running']",
    "[id='challenge-stage']",
  ];
  const hasCaptchaWidget = captchaSelectors.some(sel => document.querySelector(sel) !== null);
  if (hasCaptchaWidget) return { captchaBlocked: true };

  const bodyText = (document.body && document.body.innerText) || "";
  const captchaTextPatterns = [
    /verify\s+(you('re|are)\s+)?a?\s*human/i,
    /prove\s+you('re|are)\s+not\s+a\s+robot/i,
    /complete\s+the\s+(security\s+)?check/i,
    /attention\s+required.*cloudflare/i,
    /checking\s+your\s+browser/i,
    /enable\s+javascript\s+and\s+cookies/i,
    /ddos\s+protection\s+by\s+cloudflare/i,
  ];
  if (captchaTextPatterns.some(re => re.test(bodyText))) return { captchaBlocked: true };

  // Price
  let price = null;
  const priceEl = queryAny([
    "[itemprop='price']",
    "[data-qa='price']",
    ".rbt-article-price",
    ".wt-text-body--large",
    ".article-price",
    "#article-price",
    "[class*='price--main']",
    "[class*='price--current']",
    "[class*='articlePrice']",
  ]);
  if (priceEl) {
    price = priceEl.getAttribute("content") || textOf(priceEl);
    if (price) price = price.trim();
  }
  if (!price) {
    const all = document.querySelectorAll("span, div, p, strong, h2, h3");
    for (const el of all) {
      const t = textOf(el);
      if (t && /^[\$€£][\s]?[\d,.]+$/.test(t))            { price = t; break; }
      if (t && /^[\d,.]{4,}\s*(USD|EUR|GBP|CHF)/.test(t)) { price = t; break; }
    }
  }

  // Scope of delivery
  let scope = "Not specified";

  // Primary: Chrono24's uniquely labelled scope tooltip button
  const scopeBtn = document.querySelector(
    'button[aria-label="Learn more about Scope of delivery"]'
  );
  if (scopeBtn) {
    const parent = scopeBtn.parentElement;
    const text = Array.from(parent.childNodes)
      .filter(n => n.nodeType === Node.TEXT_NODE)
      .map(n => n.textContent.trim())
      .filter(Boolean)
      .join(" ");
    if (text) scope = text;
  }

  if (scope === "Not specified") {
    // Fallback: label-value spec tables
    const labelEls = document.querySelectorAll(
      "dt, th, .rbt-article-info-label, [class*='label'], [class*='key'], [class*='spec-name']"
    );
    for (const el of labelEls) {
      const t = textOf(el);
      if (t && /scope|delivery|box|papers|included/i.test(t)) {
        const sib = el.nextElementSibling ||
          el.parentElement?.nextElementSibling?.querySelector("dd, td, [class*='value']");
        const val = textOf(sib);
        if (val) { scope = val; break; }
      }
    }
  }

  // Reference number (used when fetching a listing to resolve its ref)
  let ref = null;
  const refLink = document.querySelector("a[data-interaction-event-context='refid']");
  if (refLink) ref = refLink.textContent.trim() || null;

  return { price, scope, url: location.href, ref };
}

/* ── Core market comp fetcher ─────────────────────────────────────── */

/**
 * Opens the search URL in a hidden background tab, extracts the cheapest
 * listing link, closes the search tab, then opens the listing in a visible
 * foreground tab and leaves it open for the user to browse.
 */
// opts.background = true  → scrape listing in a hidden tab, close it on success,
//                           bring to front only if CAPTCHA is hit.
// opts.background = false (default) → original behaviour: open listing tab in
//                           foreground, leave it open for the user to browse.
async function fetchFloorData(searchTabId, refNumber, opts = {}) {
  const background = Boolean(opts.background);
  let listingTabId = null;
  // Track whether the search tab still needs cleanup.
  // Cleared when we explicitly handle the tab (close it or hand it to the user).
  let pendingSearchTabId = searchTabId;

  try {
    // Step 1: Wait for the hidden search tab to finish loading
    sendProgress("Loading search results\u2026");
    await waitForTabLoad(searchTabId);
    // Pause before reading — avoids triggering bot detection
    await randomDelay(1500, 2500);

    // Step 2: Extract the first (cheapest) listing URL from search results
    sendProgress("Reading search results\u2026");
    const findResult = await execScript(searchTabId, findFirstListingUrl);
    const firstUrl = findResult && findResult.url;

    if (!firstUrl) {
      if (findResult && findResult.captchaBlocked) {
        // Show the search tab so the user can solve the challenge there
        chrome.tabs.update(searchTabId, { active: true }).catch(() => {});
        pendingSearchTabId = null; // Tab handed to user — don't close it
        return {
          success: false,
          noListings: true,
          captchaBlocked: true,
          refNumber,
          error: "Chrono24 is asking for a verification \u2014 complete the check in the tab that just opened, then try again.",
        };
      }
      // No CAPTCHA — search tab not useful, close it
      chrome.tabs.remove(searchTabId).catch(() => {});
      pendingSearchTabId = null;
      if (findResult && findResult.noResults) {
        return { success: false, noListings: true, refNumber, error: "No listings found in search results." };
      }
      const scrapeWarning = !findResult || findResult.scrapeWarning;
      return {
        success: false,
        noListings: true,
        scrapeWarning,
        refNumber,
        error: scrapeWarning
          ? "No listings found \u2014 Chrono24\u2019s page layout may have changed."
          : "No listings found in search results.",
      };
    }

    // First listing found — close the search tab, it's no longer needed
    chrome.tabs.remove(searchTabId).catch(() => {});
    pendingSearchTabId = null;

    // Step 3: Open the listing tab (background = hidden; foreground = visible)
    sendProgress("Opening comp listing\u2026");
    const listingTab = await chrome.tabs.create({ url: firstUrl, active: !background });
    listingTabId = listingTab.id;
    await waitForTabLoad(listingTabId);
    // Pause before reading — avoids triggering bot detection
    await randomDelay(1500, 2500);

    // Step 4: Extract price and scope from the listing page
    sendProgress("Extracting comp data\u2026");
    const details = await execScript(listingTabId, extractListingDetails);
    if (!details) throw new Error("Could not extract listing details.");

    if (details.captchaBlocked) {
      // Bring the tab to the front so the user can solve the CAPTCHA,
      // then prevent the finally block from closing it.
      chrome.tabs.update(listingTabId, { active: true }).catch(() => {});
      listingTabId = null;
      return {
        success: false,
        captchaBlocked: true,
        refNumber,
        error: "Chrono24 is asking for a verification on the listing page \u2014 complete the check in the tab that just opened, then try again.",
      };
    }

    if (background) {
      // Background mode: data captured, close the tab and stay on original page.
      // listingTabId remains set → finally block will close it.
      return { success: true, ...details };
    }

    // Foreground mode: leave the listing tab open for the user to browse.
    listingTabId = null;
    return { success: true, ...details };
  } catch (err) {
    return { success: false, error: err.message };
  } finally {
    // Close any tabs that were not explicitly handed off to the user or
    // already closed during normal flow.
    if (pendingSearchTabId) {
      chrome.tabs.remove(pendingSearchTabId).catch(() => {});
    }
    // Only close the listing tab if something went wrong (listingTabId is
    // cleared on success and captcha paths so those tabs stay open).
    if (listingTabId) {
      await chrome.tabs.remove(listingTabId).catch(() => {});
    }
  }
}

/* ── Message handler ──────────────────────────────────────────────── */

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.action === "findFloor") {
    const { type, refNumber } = msg;
    const searchUrl = type === "eu"
      ? buildEuUrl(refNumber)
      : buildGlobalUrl(refNumber);

    const release = keepAliveStart();

    (async () => {
      try {
        // Open the search tab hidden — the user never needs to see it
        const searchTab = await chrome.tabs.create({ url: searchUrl, active: false });
        const result = await fetchFloorData(searchTab.id, refNumber);
        sendResponse(result);
      } catch (err) {
        sendResponse({ success: false, error: err.message || "Failed to start floor lookup." });
      } finally {
        release();
      }
    })();

    return true; // Keep message channel open for async response
  }

  if (msg.action === "findFloorFromListingUrl") {
    const { listingUrl, type, refHint } = msg;
    const release = keepAliveStart();

    (async () => {
      try {
        let refNumber = (refHint && refHint.trim()) ? refHint.trim() : null;

        // If no ref hint, open the listing in a hidden tab to extract it
        if (!refNumber) {
          sendProgress("Resolving reference number\u2026");
          let resolveTabId = null;
          try {
            const resolveTab = await chrome.tabs.create({ url: listingUrl, active: false });
            resolveTabId = resolveTab.id;
            await waitForTabLoad(resolveTabId);
            await randomDelay(800, 1400);
            const details = await execScript(resolveTabId, extractListingDetails);
            if (details && details.ref) refNumber = details.ref;
          } catch (_) {
            // Swallow — will return error below if refNumber is still null
          } finally {
            if (resolveTabId) chrome.tabs.remove(resolveTabId).catch(() => {});
          }
        }

        if (!refNumber) {
          sendResponse({
            success: false,
            error: "Could not determine the reference number from this listing. Try opening the listing and using the extension from there.",
          });
          return;
        }

        const searchUrl = type === "eu" ? buildEuUrl(refNumber) : buildGlobalUrl(refNumber);
        const searchTab = await chrome.tabs.create({ url: searchUrl, active: false });
        // background: true → listing tab stays hidden, closes after extraction,
        //                     user stays on the search results page they came from.
        const result = await fetchFloorData(searchTab.id, refNumber, { background: true });
        sendResponse({ ...result, ref: refNumber });
      } catch (err) {
        sendResponse({ success: false, error: err.message || "Unexpected error during comp lookup." });
      } finally {
        release();
      }
    })();

    return true; // Keep message channel open for async response
  }
});
