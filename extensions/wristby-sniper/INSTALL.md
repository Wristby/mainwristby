# Wristby Sniper — Installation Guide

## What You Need
- A Chromium-based browser: **Google Chrome**, **Brave**, **Microsoft Edge**, or **Chromium**.
- No account, no subscriptions, no build step needed.

---

## Step 1 — Download the Extension Folder

Copy the `wristby-sniper` folder to your computer (the folder containing `manifest.json`). Keep all files together — do not move individual files out of the folder.

---

## Step 2 — Enable Developer Mode in Your Browser

### Google Chrome / Brave
1. Open a new tab and go to: `chrome://extensions`
2. Toggle **Developer mode** ON (top-right corner).

### Microsoft Edge
1. Open a new tab and go to: `edge://extensions`
2. Toggle **Developer mode** ON (left sidebar).

---

## Step 3 — Load the Extension

1. Click **"Load unpacked"** (top-left on the extensions page).
2. In the file picker, navigate to and select the `wristby-sniper` folder.
3. Click **"Select Folder"** (or "Open").

The **Wristby Sniper** extension will appear in your extensions list with a gold circle icon.

---

## Step 4 — Pin It to Your Toolbar (Recommended)

1. Click the puzzle piece icon (🧩) in your browser toolbar.
2. Find **Wristby Sniper** and click the pin icon 📌 next to it.
3. The gold icon will now appear in your toolbar for one-click access.

---

## How to Use

### Reading a Listing
1. Navigate to any watch listing on [chrono24.com](https://www.chrono24.com).
2. Click the Wristby Sniper icon — the popup shows the Reference Number, Price, and Box/Papers status extracted from the page.

### Sending a Listing to WRISTBY
1. Install or reload the extension from `extensions/wristby-sniper` after updating it.
2. In WRISTBY, open **Track a listing**, enter the Chrono24 URL, and click **Fetch details**.
3. The listing opens in a visible tab. The extension reads the page and sends the captured fields back to the open WRISTBY form.

This flow reads only the listing page opened by that Fetch action. If the extension cannot read the page, WRISTBY falls back to its standard fetch and the fields remain editable.

### Finding Market Comps
- Click **Find Global Floor** to search worldwide (sorted lowest price first). The popup shows the cheapest listing's price, Box/Papers status, and a link to that listing.
- Click **Find EU Floor** to search EU sellers only (sorted lowest price, EUR).
- A new tab opens with the search results. The popup also displays the floor listing's details.
  > **Note:** The extension briefly opens the cheapest listing in a background tab to read its data, then closes it automatically.

### Canned Messages
1. Click the **＋** button in the Canned Messages section.
2. Enter a label (e.g., "Cash Offer") and your message text. Click **Save**.
3. To send a message:
   - Open a Chrono24 chat/contact window with a seller.
   - Click the Wristby Sniper icon.
   - Click **Inject** next to the message you want — the text appears in the chat input, ready to send.
4. To edit or delete a message, use the ✏️ and 🗑 buttons.

---

## Troubleshooting

| Issue | Fix |
|---|---|
| Popup shows "Not on a listing" | Make sure you're on a specific watch listing page (not a search or home page). |
| Price / Ref not found | Refresh the listing page and try again — the extension reads the live DOM. |
| "Inject" button is greyed out | You must be on a Chrono24 chat/contact page for injection to work. |
| Market comp shows an error | Chrono24 may have updated their layout. Try refreshing the search tab. |
| Extension disappeared | Go to `chrome://extensions` and re-enable it (or re-load unpacked). |

---

## Permissions Explained

| Permission | Why it's needed |
|---|---|
| `storage` | Saves your canned messages locally (never sent anywhere). |
| `tabs` | Opens search result and listing tabs for market comp data. |
| `scripting` | Reads listing data and injects messages into Chrono24 pages. |
| `activeTab` | Reads data from the tab you're currently viewing. |
| `chrono24.com` host access | All data is read directly from Chrono24 — no external servers involved. |

**Your data never leaves your browser.** Canned messages are stored locally using `chrome.storage.local`.

---

## Regenerating Icons (Optional)

The icons were pre-generated. If you ever need to regenerate them:
```bash
node generate-icons.js
```
This requires Node.js to be installed.
