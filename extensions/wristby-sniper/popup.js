/**
 * popup.js — Wristby Sniper
 * Orchestrates the popup UI:
 *   - Reads current listing data from the active tab's content script
 *   - Manages Global / EU floor fetching
 *   - Manages canned messages (add / edit / delete / inject)
 */

"use strict";

/* ── DOM refs ─────────────────────────────────────────────────────── */

const $ = id => document.getElementById(id);

const notOnListing  = $("not-on-listing");
const listingData   = $("listing-data");
const refNumberEl   = $("ref-number");
const listingPriceEl= $("listing-price");
const scopeEl       = $("scope-of-delivery");

const manualRefInput = $("manual-ref-input");

const btnGlobal     = $("btn-global");
const btnEu         = $("btn-eu");
const globalResult  = $("global-result");
const euResult      = $("eu-result");
const globalPrice   = $("global-price");
const globalScope   = $("global-scope");
const globalLink    = $("global-link");
const euPrice       = $("eu-price");
const euScope       = $("eu-scope");
const euLink        = $("eu-link");
const compLoader    = $("comp-loader");
const loaderMsg     = $("loader-msg");
const compError     = $("comp-error");
const globalDelta   = $("global-delta");
const euDelta       = $("eu-delta");

const thresholdInput = $("threshold-input");

const marginInput    = $("margin-input");
const shippingSelect = $("shipping-select");
const shippingCustom = $("shipping-custom");
const globalTarget   = $("global-target");
const euTarget       = $("eu-target");

const messagesList  = $("messages-list");
const noMessages    = $("no-messages");
const btnAddMsg     = $("btn-add-msg");
const msgForm       = $("msg-form");
const msgLabelInput = $("msg-label");
const msgBodyInput  = $("msg-body");
const btnSaveMsg    = $("btn-save-msg");
const btnCancelMsg  = $("btn-cancel-msg");

const searchResultsSection = $("search-results-section");
const searchResultsList    = $("search-results-list");
const searchResultsEmpty   = $("search-results-empty");

/* ── State ────────────────────────────────────────────────────────── */

let currentRef         = null;
let activeTab          = null;
let onChatPage         = false;
let editingIndex       = null; // null = new message, number = editing existing
let acceptablePremiumPct = 10; // default; overridden from storage on init
let targetMarginPct    = 15;   // default; overridden from storage on init
let shippingFee        = 0;    // default; overridden from storage on init

/* ── Utilities ────────────────────────────────────────────────────── */

function show(...els) { els.forEach(e => e.classList.remove("hidden")); }
function hide(...els) { els.forEach(e => e.classList.add("hidden")); }

function syncCompButtons() {
  const hasRef = manualRefInput.value.trim().length > 0;
  btnGlobal.disabled = !hasRef;
  btnEu.disabled = !hasRef;
}

function isChrono24ChatUrl(url = "") {
  return url.includes("chrono24.com") && (
    url.includes("/message") ||
    url.includes("/chat") ||
    url.includes("/contact") ||
    url.includes("/ask-seller") ||
    url.includes("/inquiry")
  );
}

/* ── Current listing ──────────────────────────────────────────────── */

async function loadCurrentListing() {
  // Always reset the search results section; shown only on search pages
  hide(searchResultsSection);
  searchResultsList.innerHTML = "";
  hide(searchResultsEmpty);

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;
    activeTab = tab;

    // Default to URL pattern; then try DOM-based detection so inline/modal
    // chat panels on listing pages are also recognised.
    onChatPage = isChrono24ChatUrl(tab.url || "");
    try {
      const chatCheck = await chrome.tabs.sendMessage(tab.id, { action: "hasChatInput" });
      if (chatCheck && chatCheck.found) onChatPage = true;
    } catch (_) {
      // Content script not yet ready — URL-based result stands.
    }

    if (!tab.url || !tab.url.includes("chrono24.com")) {
      notOnListing.textContent = "Navigate to a Chrono24 watch listing to see details.";
      hide(listingData);
      show(notOnListing);
      syncCompButtons();
      return;
    }

    // ── Search results page — show quick-comp listing panel ────────────
    if (tab.url.includes("/search/")) {
      notOnListing.textContent = "Browsing search results — click a floor button below to check any listing.";
      hide(listingData);
      show(notOnListing);
      let listings = [];
      try {
        listings = await chrome.tabs.sendMessage(tab.id, { action: "getSearchResultListings" });
      } catch (_) {
        // content script not ready
      }
      renderSearchResults(Array.isArray(listings) ? listings : []);
      syncCompButtons();
      return;
    }

    let data = null;
    try {
      data = await chrome.tabs.sendMessage(tab.id, { action: "getListingData" });
    } catch (_) {
      // Content script not yet injected or tab not ready
    }

    if (!data || (!data.refNumber && !data.price)) {
      notOnListing.textContent = "Open a specific watch listing to see its details.";
      hide(listingData);
      show(notOnListing);
      syncCompButtons();
      return;
    }

    refNumberEl.textContent   = data.refNumber  || "Not found";
    listingPriceEl.textContent= data.price      || "Not found";
    scopeEl.textContent       = data.scope      || "Not specified";

    currentRef = data.refNumber;
    hide(notOnListing);
    show(listingData);

    if (currentRef && !manualRefInput.value.trim()) {
      manualRefInput.value = currentRef;
    }
    syncCompButtons();
  } catch (err) {
    notOnListing.textContent = "Could not read page data.";
    hide(listingData);
    show(notOnListing);
    syncCompButtons();
  }
}

/* ── Price delta helpers ──────────────────────────────────────────── */

function extractCurrency(str) {
  if (!str) return null;
  const match = str.match(/[A-Z]{2,3}/);
  return match ? match[0] : null;
}

function parsePrice(str) {
  if (!str) return null;
  const numStr = str.replace(/[^\d.,]/g, "");
  if (!numStr) return null;

  const lastDot   = numStr.lastIndexOf(".");
  const lastComma = numStr.lastIndexOf(",");

  let normalized;
  if (lastDot > -1 && lastComma > -1) {
    if (lastDot > lastComma) {
      normalized = numStr.replace(/,/g, "");
    } else {
      normalized = numStr.replace(/\./g, "").replace(",", ".");
    }
  } else if (lastComma > -1) {
    const afterComma = numStr.slice(lastComma + 1);
    normalized = afterComma.length === 3
      ? numStr.replace(/,/g, "")
      : numStr.replace(",", ".");
  } else if (lastDot > -1) {
    const afterDot = numStr.slice(lastDot + 1);
    normalized = afterDot.length === 3
      ? numStr.replace(/\./g, "")
      : numStr;
  } else {
    normalized = numStr;
  }

  const num = parseFloat(normalized);
  return isNaN(num) ? null : num;
}

function renderDelta(type, floorPriceStr) {
  const deltaEl = type === "global" ? globalDelta : euDelta;
  const listingStr = listingPriceEl.textContent;

  const listingCurrency = extractCurrency(listingStr);
  const floorCurrency   = extractCurrency(floorPriceStr || "");

  if (listingCurrency && floorCurrency && listingCurrency !== floorCurrency) {
    deltaEl.textContent = "Different currencies \u2014 comparison not available";
    deltaEl.classList.remove("delta-green", "delta-red");
    show(deltaEl);
    return;
  }

  const listingVal = parsePrice(listingStr);
  const floorVal   = parsePrice(floorPriceStr);

  if (!listingVal || !floorVal) { hide(deltaEl); return; }

  const diff    = listingVal - floorVal;
  const pct     = (diff / floorVal) * 100;
  const absDiff = Math.abs(Math.round(diff));
  const absPct  = Math.abs(pct).toFixed(1);

  const currency = listingCurrency ? listingCurrency + "\u00a0" : "";

  let text;
  if (absDiff < 1) {
    text = "At floor price";
  } else if (diff > 0) {
    text = `${currency}${absDiff.toLocaleString()} above floor (${absPct}%)`;
  } else {
    text = `${currency}${absDiff.toLocaleString()} below floor (${absPct}%)`;
  }

  deltaEl.textContent = text;
  deltaEl.classList.remove("delta-green", "delta-red");
  if (diff <= 0 || pct <= acceptablePremiumPct) {
    deltaEl.classList.add("delta-green");
  } else {
    deltaEl.classList.add("delta-red");
  }
  show(deltaEl);
}

/* ── Target buy price helpers ─────────────────────────────────────── */

const CHRONO24_FEE = 0.065;

function calcTargetBuyPrice(floorPriceStr) {
  const floorVal = parsePrice(floorPriceStr);
  if (!floorVal) return null;           // unparseable price — hide row
  const netSell = floorVal * (1 - CHRONO24_FEE) - shippingFee;
  if (netSell <= 0) return "NEGATIVE";  // shipping exceeds proceeds — show "—"
  return netSell * (1 - targetMarginPct / 100);
}

function formatTargetPrice(floorPriceStr) {
  const targetVal = calcTargetBuyPrice(floorPriceStr);
  if (targetVal === null) return null;
  if (targetVal === "NEGATIVE") return "\u2014";
  const currency = extractCurrency(floorPriceStr) || "";
  const prefix = currency ? currency + "\u00a0" : "";
  return prefix + Math.round(targetVal).toLocaleString();
}

function buildTargetPriceHtml(floorPriceStr) {
  const formatted = formatTargetPrice(floorPriceStr);
  if (formatted === null) return "";
  return `
    <div class="target-buy-row" data-floor-price="${escapeHtml(floorPriceStr)}">
      <span class="target-buy-label">Target Buy Price</span>
      <span class="target-buy-val">${escapeHtml(formatted)}</span>
    </div>`;
}

function renderTargetPrice(type, floorPriceStr) {
  const el = type === "global" ? globalTarget : euTarget;
  const formatted = formatTargetPrice(floorPriceStr);
  if (formatted === null) {
    hide(el);
    return;
  }
  el.dataset.floorPrice = floorPriceStr;
  el.innerHTML = `
    <span class="target-buy-label">Target Buy Price</span>
    <span class="target-buy-val">${escapeHtml(formatted)}</span>`;
  show(el);
}

/* ── Search results quick-comp ────────────────────────────────────── */

function buildSearchDeltaHtml(listedPriceStr, floorPriceStr) {
  const listedCurrency = extractCurrency(listedPriceStr);
  const floorCurrency  = extractCurrency(floorPriceStr);
  if (listedCurrency && floorCurrency && listedCurrency !== floorCurrency) {
    return `<div class="price-delta" style="background:#f5f5f5;color:#888;">Different currencies</div>`;
  }
  const listedVal = parsePrice(listedPriceStr);
  const floorVal  = parsePrice(floorPriceStr);
  if (!listedVal || !floorVal) return "";

  const diff    = listedVal - floorVal;
  const pct     = (diff / floorVal) * 100;
  const absDiff = Math.abs(Math.round(diff));
  const absPct  = Math.abs(pct).toFixed(1);
  const currency = listedCurrency ? listedCurrency + "\u00a0" : "";

  let text;
  if (absDiff < 1) {
    text = "At floor price";
  } else if (diff > 0) {
    text = `${currency}${absDiff.toLocaleString()} above floor (${absPct}%)`;
  } else {
    text = `${currency}${absDiff.toLocaleString()} below floor (${absPct}%)`;
  }

  const cls = (diff <= 0 || pct <= acceptablePremiumPct) ? "delta-green" : "delta-red";
  return `<div class="price-delta ${cls}">${escapeHtml(text)}</div>`;
}

function renderSearchResults(listings) {
  searchResultsList.innerHTML = "";

  if (!listings || listings.length === 0) {
    show(searchResultsEmpty);
    show(searchResultsSection);
    return;
  }
  hide(searchResultsEmpty);
  show(searchResultsSection);

  listings.forEach(listing => {
    const row = document.createElement("div");
    row.className = "search-result-row";
    row.innerHTML = `
      <div class="search-result-main">
        <div class="search-result-info">
          <div class="search-result-title">${escapeHtml(listing.title || "Watch listing")}</div>
          ${listing.price ? `<div class="search-result-price">${escapeHtml(listing.price)}</div>` : ""}
        </div>
        <div class="search-result-actions">
          <button class="btn-sr-floor btn-sr-both" data-type="both">Find Both</button>
          <button class="btn-sr-floor" data-type="global">Global Floor</button>
          <button class="btn-sr-floor eu" data-type="eu">EU Floor</button>
        </div>
      </div>
      <div class="search-result-comp hidden"></div>
    `;
    row.querySelector("[data-type='both']").addEventListener("click", () =>
      triggerBothCompsForListing(row, listing)
    );
    row.querySelector("[data-type='global']").addEventListener("click", () =>
      triggerCompForListing(row, listing, "global")
    );
    row.querySelector("[data-type='eu']").addEventListener("click", () =>
      triggerCompForListing(row, listing, "eu")
    );
    searchResultsList.appendChild(row);
  });
}

async function triggerCompForListing(row, listing, type) {
  const compDiv  = row.querySelector(".search-result-comp");
  const globalBtn = row.querySelector("[data-type='global']");
  const euBtn     = row.querySelector("[data-type='eu']");

  globalBtn.disabled = true;
  euBtn.disabled = true;

  const label = type === "eu" ? "EU" : "Global";
  compDiv.innerHTML = `<div class="sr-loader"><div class="sr-spinner"></div><span>Searching ${label} listings…</span></div>`;
  show(compDiv);

  try {
    const result = await chrome.runtime.sendMessage({
      action: "findFloorFromListingUrl",
      listingUrl: listing.url,
      type,
      refHint: listing.ref || null,
    });

    if (!result || !result.success) {
      const errText = (result && result.error) || "No listings found.";
      const cls = (result && result.noListings && !result.scrapeWarning) ? "no-results-msg" : "sr-error";
      compDiv.innerHTML = `<div class="${cls}">${escapeHtml(errText)}</div>`;
      return;
    }

    const refBadge = result.ref ? ` · ${escapeHtml(result.ref)}` : "";
    const deltaHtml = buildSearchDeltaHtml(listing.price || "", result.price || "");
    const targetHtml = buildTargetPriceHtml(result.price || "");
    compDiv.innerHTML = `
      <div class="sr-comp-label">${label} Floor${refBadge}</div>
      <div class="sr-comp-row">
        <span class="sr-comp-key">Price</span>
        <span class="sr-comp-val">${escapeHtml(result.price || "N/A")}</span>
      </div>
      <div class="sr-comp-row">
        <span class="sr-comp-key">Box / Papers</span>
        <span class="sr-comp-val">${escapeHtml(result.scope || "Not specified")}</span>
      </div>
      ${deltaHtml}
      ${targetHtml}
      <a class="sr-comp-link" href="${escapeHtml(result.url || "#")}" target="_blank">View listing →</a>
    `;
  } catch (err) {
    compDiv.innerHTML = `<div class="sr-error">Error: ${escapeHtml(err.message)}</div>`;
  } finally {
    globalBtn.disabled = false;
    euBtn.disabled = false;
  }
}

async function triggerBothCompsForListing(row, listing) {
  const compDiv   = row.querySelector(".search-result-comp");
  const bothBtn   = row.querySelector("[data-type='both']");
  const globalBtn = row.querySelector("[data-type='global']");
  const euBtn     = row.querySelector("[data-type='eu']");

  bothBtn.disabled = true;
  globalBtn.disabled = true;
  euBtn.disabled = true;

  compDiv.innerHTML = `<div class="sr-loader"><div class="sr-spinner"></div><span>Searching Global &amp; EU listings…</span></div>`;
  show(compDiv);

  try {
    const [globalSettled, euSettled] = await Promise.allSettled([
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
    ]);

    function buildColHtml(settled, label) {
      if (settled.status === "rejected") {
        return `
          <div class="sr-both-col">
            <div class="sr-comp-label">${label} Floor</div>
            <div class="sr-error">Error: ${escapeHtml(settled.reason?.message || "Unknown error")}</div>
          </div>`;
      }
      const result = settled.value;
      if (!result || !result.success) {
        const errText = (result && result.error) || "No listings found.";
        const cls = (result && result.noListings && !result.scrapeWarning) ? "no-results-msg" : "sr-error";
        return `
          <div class="sr-both-col">
            <div class="sr-comp-label">${label} Floor</div>
            <div class="${cls}">${escapeHtml(errText)}</div>
          </div>`;
      }
      const refBadge = result.ref ? ` · ${escapeHtml(result.ref)}` : "";
      const deltaHtml = buildSearchDeltaHtml(listing.price || "", result.price || "");
      const targetHtml = buildTargetPriceHtml(result.price || "");
      return `
        <div class="sr-both-col">
          <div class="sr-comp-label">${label} Floor${refBadge}</div>
          <div class="sr-comp-row">
            <span class="sr-comp-key">Price</span>
            <span class="sr-comp-val">${escapeHtml(result.price || "N/A")}</span>
          </div>
          <div class="sr-comp-row">
            <span class="sr-comp-key">Box / Papers</span>
            <span class="sr-comp-val">${escapeHtml(result.scope || "Not specified")}</span>
          </div>
          ${deltaHtml}
          ${targetHtml}
          <a class="sr-comp-link" href="${escapeHtml(result.url || "#")}" target="_blank">View listing →</a>
        </div>`;
    }

    compDiv.innerHTML = `
      <div class="sr-both-results">
        ${buildColHtml(globalSettled, "Global")}
        ${buildColHtml(euSettled, "EU")}
      </div>`;
  } catch (err) {
    compDiv.innerHTML = `<div class="sr-error">Error: ${escapeHtml(err.message)}</div>`;
  } finally {
    bothBtn.disabled = false;
    globalBtn.disabled = false;
    euBtn.disabled = false;
  }
}

/* ── Market comp engine ───────────────────────────────────────────── */

function setLoading(msg) {
  loaderMsg.textContent = msg;
  show(compLoader);
  hide(compError);
}

function setError(msg) {
  compError.textContent = msg;
  compError.classList.remove("no-results-msg");
  compError.classList.add("error-msg");
  show(compError);
  hide(compLoader);
}

function setNoResults(msg) {
  compError.textContent = msg;
  compError.classList.remove("error-msg");
  compError.classList.add("no-results-msg");
  show(compError);
  hide(compLoader);
}

// Update the loader message text in real time as the background worker sends
// progress steps (loading search tab → opening listing → extracting data).
// Interleaving is not a concern: the main comp buttons are disabled during an
// active lookup (only one can run at a time), and search-result quick-comp
// rows have their own per-row spinners that don't use loaderMsg.
chrome.runtime.onMessage.addListener(msg => {
  if (msg.action === "progressUpdate" && loaderMsg && !compLoader.classList.contains("hidden")) {
    loaderMsg.textContent = msg.message;
  }
});

function renderCompResult(type, data) {
  hide(compLoader);
  if (!data.success) {
    if (data.captchaBlocked) {
      setError(
        data.error ||
        "Chrono24 is asking for a verification \u2014 complete the challenge in the open tab, then try again."
      );
      return;
    }
    if (data.noListings) {
      const ref = data.refNumber || manualRefInput.value.trim();
      if (data.scrapeWarning) {
        setError(
          `No listings found for ref ${ref}. ` +
          "Chrono24 may have updated their page \u2014 try opening the search manually to confirm."
        );
      } else {
        setNoResults(`No listings found for ref ${ref}`);
      }
    } else {
      setError(data.error || "Failed to fetch comp data.");
    }
    return;
  }
  if (type === "global") {
    globalPrice.textContent = data.price || "N/A";
    globalScope.textContent = data.scope || "Not specified";
    globalLink.href = data.url || "#";
    show(globalResult);
  } else {
    euPrice.textContent = data.price || "N/A";
    euScope.textContent = data.scope || "Not specified";
    euLink.href = data.url || "#";
    show(euResult);
  }
  renderDelta(type, data.price);
  renderTargetPrice(type, data.price);
}

manualRefInput.addEventListener("input", syncCompButtons);

btnGlobal.addEventListener("click", async () => {
  const refToUse = manualRefInput.value.trim();
  if (!refToUse) return;
  setLoading("Searching global listings…");
  hide(globalResult, euResult, compError, globalDelta, euDelta, globalTarget, euTarget);
  btnGlobal.disabled = true;
  btnEu.disabled = true;

  try {
    const result = await chrome.runtime.sendMessage({
      action: "findFloor",
      type: "global",
      refNumber: refToUse,
    });
    renderCompResult("global", result);
  } catch (err) {
    setError("Error: " + err.message);
  } finally {
    syncCompButtons();
  }
});

btnEu.addEventListener("click", async () => {
  const refToUse = manualRefInput.value.trim();
  if (!refToUse) return;
  setLoading("Searching EU listings…");
  hide(globalResult, euResult, compError, globalDelta, euDelta, globalTarget, euTarget);
  btnGlobal.disabled = true;
  btnEu.disabled = true;

  try {
    const result = await chrome.runtime.sendMessage({
      action: "findFloor",
      type: "eu",
      refNumber: refToUse,
    });
    renderCompResult("eu", result);
  } catch (err) {
    setError("Error: " + err.message);
  } finally {
    syncCompButtons();
  }
});

/* ── Canned messages ──────────────────────────────────────────────── */

async function getMessages() {
  const result = await chrome.storage.local.get("cannedMessages");
  return result.cannedMessages || [];
}

async function saveMessages(messages) {
  await chrome.storage.local.set({ cannedMessages: messages });
}

async function renderMessages() {
  const messages = await getMessages();
  messagesList.innerHTML = "";

  if (messages.length === 0) {
    show(noMessages);
    return;
  }
  hide(noMessages);

  messages.forEach((msg, index) => {
    const item = document.createElement("div");
    item.className = "msg-item";

    const injectDisabled = !onChatPage ? "disabled title=\"Open a Chrono24 chat to inject messages\"" : "";

    item.innerHTML = `
      <div class="msg-item-header">
        <span class="msg-item-label">${escapeHtml(msg.label)}</span>
        <div class="msg-item-controls">
          <button class="btn-inject" data-index="${index}" ${injectDisabled}>Inject</button>
          <button class="btn-edit" data-index="${index}" title="Edit">✏️</button>
          <button class="btn-delete" data-index="${index}" title="Delete">🗑</button>
        </div>
      </div>
      <div class="msg-item-body">${escapeHtml(msg.text)}</div>
    `;
    messagesList.appendChild(item);
  });

  // Bind inject buttons
  messagesList.querySelectorAll(".btn-inject").forEach(btn => {
    btn.addEventListener("click", async () => {
      const idx = parseInt(btn.dataset.index, 10);
      const msgs = await getMessages();
      const text = msgs[idx]?.text;
      if (!text || !activeTab) return;

      try {
        const response = await chrome.tabs.sendMessage(activeTab.id, {
          action: "injectMessage",
          text,
        });
        if (response && !response.success) {
          alert(response.error || "Could not inject message.");
        }
      } catch (err) {
        alert("Could not reach the page. Make sure the chat window is open.");
      }
    });
  });

  // Bind edit buttons
  messagesList.querySelectorAll(".btn-edit").forEach(btn => {
    btn.addEventListener("click", async () => {
      const idx = parseInt(btn.dataset.index, 10);
      const msgs = await getMessages();
      const msg = msgs[idx];
      if (!msg) return;
      editingIndex = idx;
      msgLabelInput.value = msg.label;
      msgBodyInput.value = msg.text;
      show(msgForm);
      msgLabelInput.focus();
    });
  });

  // Bind delete buttons
  messagesList.querySelectorAll(".btn-delete").forEach(btn => {
    btn.addEventListener("click", async () => {
      const idx = parseInt(btn.dataset.index, 10);
      if (!confirm("Delete this canned message?")) return;
      const msgs = await getMessages();
      msgs.splice(idx, 1);
      await saveMessages(msgs);
      await renderMessages();
    });
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

btnAddMsg.addEventListener("click", () => {
  editingIndex = null;
  msgLabelInput.value = "";
  msgBodyInput.value = "";
  show(msgForm);
  hide(noMessages);
  msgLabelInput.focus();
});

btnCancelMsg.addEventListener("click", () => {
  hide(msgForm);
  editingIndex = null;
});

btnSaveMsg.addEventListener("click", async () => {
  const label = msgLabelInput.value.trim();
  const text  = msgBodyInput.value.trim();

  if (!label) { msgLabelInput.focus(); return; }
  if (!text)  { msgBodyInput.focus();  return; }

  const msgs = await getMessages();

  if (editingIndex !== null) {
    msgs[editingIndex] = { label, text };
  } else {
    msgs.push({ label, text });
  }

  await saveMessages(msgs);
  hide(msgForm);
  editingIndex = null;
  await renderMessages();
});

/* ── Open comp links in new tab (prevent closing popup) ───────────── */

document.addEventListener("click", e => {
  const link = e.target.closest("a[target='_blank']");
  if (link) {
    e.preventDefault();
    chrome.tabs.create({ url: link.href, active: true });
  }
});

/* ── Chat state polling ───────────────────────────────────────────── */

function syncInjectButtons() {
  messagesList.querySelectorAll(".btn-inject").forEach(btn => {
    btn.disabled = !onChatPage;
    btn.title = onChatPage ? "" : "Open a Chrono24 chat to inject messages";
  });
}

async function pollChatState() {
  if (!activeTab) return;
  try {
    // Refresh the active tab so URL changes (e.g. navigating to a chat page)
    // are reflected without reopening the popup.
    const [freshTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (freshTab) activeTab = freshTab;

    let found = isChrono24ChatUrl(activeTab.url || "");

    if (!found) {
      try {
        const chatCheck = await chrome.tabs.sendMessage(activeTab.id, { action: "hasChatInput" });
        if (chatCheck && chatCheck.found) found = true;
      } catch (_) {
        // Content script not yet ready — URL-based result stands
      }
    }

    if (found !== onChatPage) {
      onChatPage = found;
      syncInjectButtons();
    }
  } catch (_) {
    // Tab not reachable — keep existing state
  }
}

/* ── Threshold setting ────────────────────────────────────────────── */

async function loadThreshold() {
  const result = await chrome.storage.local.get("acceptablePremiumPct");
  if (typeof result.acceptablePremiumPct === "number") {
    acceptablePremiumPct = result.acceptablePremiumPct;
  }
  thresholdInput.value = acceptablePremiumPct;
}

thresholdInput.addEventListener("change", async () => {
  const raw = parseFloat(thresholdInput.value);
  if (isNaN(raw) || raw < 0) {
    thresholdInput.value = acceptablePremiumPct;
    return;
  }
  const clamped = Math.min(raw, 100);
  acceptablePremiumPct = clamped;
  thresholdInput.value = clamped;
  await chrome.storage.local.set({ acceptablePremiumPct: clamped });

  if (!globalResult.classList.contains("hidden") && globalPrice.textContent) {
    renderDelta("global", globalPrice.textContent);
  }
  if (!euResult.classList.contains("hidden") && euPrice.textContent) {
    renderDelta("eu", euPrice.textContent);
  }
});

/* ── Price target settings ────────────────────────────────────────── */

async function loadPriceTargetSettings() {
  const stored = await chrome.storage.local.get(["targetMarginPct", "shippingFee"]);
  if (typeof stored.targetMarginPct === "number") targetMarginPct = stored.targetMarginPct;
  if (typeof stored.shippingFee     === "number") shippingFee     = stored.shippingFee;
  marginInput.value = targetMarginPct;
  // Try to match the stored value against a preset option (excluding "custom")
  const options = Array.from(shippingSelect.options).filter(o => o.value !== "custom");
  const match = options.find(o => Number(o.value) === shippingFee);
  if (match) {
    match.selected = true;
    hide(shippingCustom);
  } else {
    // Stored value is a custom amount — select "Other…" and show the text input
    shippingSelect.value = "custom";
    shippingCustom.value = shippingFee;
    show(shippingCustom);
  }
}

function recalcVisibleTargetPrices() {
  // Recalc main comp panel target rows
  if (!globalResult.classList.contains("hidden") && globalPrice.textContent) {
    renderTargetPrice("global", globalPrice.textContent);
  }
  if (!euResult.classList.contains("hidden") && euPrice.textContent) {
    renderTargetPrice("eu", euPrice.textContent);
  }
  // Recalc all search quick-comp target rows using stored floor price data-attribute
  document.querySelectorAll("#search-results-list .target-buy-row[data-floor-price]").forEach(el => {
    const floorPrice = el.dataset.floorPrice;
    const formatted = formatTargetPrice(floorPrice);
    const valEl = el.querySelector(".target-buy-val");
    if (valEl) valEl.textContent = formatted !== null ? formatted : "\u2014";
  });
}

marginInput.addEventListener("change", async () => {
  const raw = parseFloat(marginInput.value);
  if (isNaN(raw) || raw < 0) { marginInput.value = targetMarginPct; return; }
  const clamped = Math.min(raw, 100);
  targetMarginPct = clamped;
  marginInput.value = clamped;
  await chrome.storage.local.set({ targetMarginPct: clamped });
  recalcVisibleTargetPrices();
});

shippingSelect.addEventListener("change", async () => {
  if (shippingSelect.value === "custom") {
    show(shippingCustom);
    shippingCustom.focus();
    return; // wait for the user to type a value
  }
  hide(shippingCustom);
  const val = Number(shippingSelect.value);
  shippingFee = isNaN(val) ? 0 : val;
  await chrome.storage.local.set({ shippingFee });
  recalcVisibleTargetPrices();
});

shippingCustom.addEventListener("input", async () => {
  const raw = parseFloat(shippingCustom.value);
  if (isNaN(raw) || raw < 0) return; // wait until a valid number is typed
  shippingFee = raw;
  await chrome.storage.local.set({ shippingFee });
  recalcVisibleTargetPrices();
});

shippingCustom.addEventListener("change", async () => {
  const raw = parseFloat(shippingCustom.value);
  if (isNaN(raw) || raw < 0) {
    shippingCustom.value = shippingFee >= 0 ? shippingFee : 0;
    return;
  }
  shippingFee = raw;
  shippingCustom.value = raw;
  await chrome.storage.local.set({ shippingFee });
  recalcVisibleTargetPrices();
});

/* ── Init ─────────────────────────────────────────────────────────── */

(async () => {
  await loadThreshold();
  await loadPriceTargetSettings();
  await loadCurrentListing();
  await renderMessages();

  // React instantly when the active tab navigates (e.g. user opens a chat page).
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (!activeTab || tabId !== activeTab.id) return;
    if (changeInfo.status === "loading" || changeInfo.url) {
      pollChatState();
    }
  });

  // Also listen for the user switching to a different tab so we can re-evaluate.
  chrome.tabs.onActivated.addListener(() => {
    pollChatState();
  });

  // Fallback poll — catches anything the event listeners miss (e.g. SPA nav that
  // doesn't change the tab URL but mutates the DOM to show a chat panel).
  // 200 ms keeps transitions within the ~200 ms target even for DOM-only changes.
  setInterval(pollChatState, 200);
})();
