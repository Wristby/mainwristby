---
name: Chrono24 browser import
description: User's intended browser-based workflow for capturing Chrono24 listing details into the negotiation tracker.
---

For the Chrono24 tracking feature, Fetch should open the supplied listing visibly in the user's browser and use the listing page's DOM to populate the editable fields. Keep manual corrections available and do not route this action through hidden-tab market-search automation.

**Why:** The user explicitly wants Fetch to open the URL they entered and bring the inspected listing fields back into the tracking form.

**How to apply:** Use a user-initiated visible listing tab and extract only the requested fields (brand, model, reference, scope of delivery, and price); preserve editable/manual fallback.
