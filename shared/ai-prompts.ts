export const DEFAULT_LISTING_TITLE_PROMPT = `Create a concise, searchable marketplace title for this watch.
Use a keyword-style title, not a sentence. Include the brand, model, reference, year, and condition when available. Include box or papers only when present. Do not include pricing or invent details.

Brand: {{brand}}
Model: {{model}}
Reference: {{referenceNumber}}
Year: {{year}}
Condition: {{condition}}
Original box: {{box}}
Papers/cards: {{papers}}`;

export const DEFAULT_REDDIT_DESCRIPTION_PROMPT = `Write one concise, factual paragraph for the description portion of a Reddit r/Watchexchange sale post. Use a natural, straightforward seller voice. Focus on the supplied watch identity, year, condition, and included accessories. Do not invent movement, dial, service history, provenance, authenticity, shipping, or payment claims. Do not include a price because it is added separately.

Brand: {{brand}}
Model: {{model}}
Reference: {{referenceNumber}}
Year: {{year}}
Condition: {{condition}}
Original box: {{box}}
Papers/cards: {{papers}}`;
