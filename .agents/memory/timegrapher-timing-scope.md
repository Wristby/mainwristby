---
name: Timegrapher timing scope
description: User's stated scope for integrating Timegrapher into WRISTBY.
---

The user said the Timegrapher integration will be run locally, used only by them, and not distributed.

**Why:** the user explicitly clarified this when discussing the upstream project's license.

**How to apply:** Scope timing integration decisions to this private, personal use case. Do not expand the work for public distribution unless the user asks.

The timing printout targets a 57 mm thermal receipt roll on a SAM4S GIANT-100 and uses English labels with the WRISTBY logo.

**Why:** The user changed the requested roll size to 57 mm after testing the receipt and asked to optimize the printout for it.

**How to apply:** Keep the image receipt within the GIANT-100's 58 mm paper path at 180 dpi; wrap text for the narrower roll and verify the result on the actual printer.

The current macOS printer queue exposes only an 80 × 200 mm paper size while the user loads 57 mm stock; the image receipt is sized to the queue width to use more of the physical roll.

**Why:** The user reported that the 57 mm output occupied only about half the roll and that no narrower paper size was available.

**How to apply:** If a true 57/58 mm custom size becomes available, retarget the image to that width. Avoid forcing an automatic roll height, which previously stopped printing.

For Omega Co-Axial presets, keep movement-specific lift-angle data separate from settings required by named timing-machine models. Preserve existing editable values when sources conflict or do not verify a field, and label lower-confidence references clearly.

**Why:** Omega service guides describe equipment-specific Co-Axial modes, while the browser analyzer has no verified equivalent.

**How to apply:** Only prefill sourced values; do not present a browser preset as an Omega service-machine mode or treat unverified amplitude as calibrated.

The Weishi comparison that showed lower amplitude and higher beat error was performed on a non-Co-Axial movement. Do not attribute that discrepancy to Co-Axial support.

**Why:** The user explicitly corrected the movement type after an initial Co-Axial explanation.

**How to apply:** Investigate general timing, settings, and audio-pipeline causes for that comparison; ask for the exact movement, both devices' settings, and paired values before assigning a cause.
