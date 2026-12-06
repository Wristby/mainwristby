import type { InventoryItem } from "@shared/schema";

export type RedditListingFields = Pick<
  InventoryItem,
  "brand" | "model" | "referenceNumber" | "year" | "condition" | "box" | "papers" | "listPrice" | "description"
>;

export function redditWatchName(item: Pick<RedditListingFields, "brand" | "model">) {
  return `${item.brand} ${item.model}`.trim() || "Watch";
}

function boxAndPapers(item: Pick<RedditListingFields, "box" | "papers">) {
  if (item.box && item.papers) return "Box and papers";
  if (item.box) return "Box only";
  if (item.papers) return "Papers only";
  return "No box or papers";
}

export function buildRedditPostTitle(item: RedditListingFields) {
  const titleParts = ["[WTS]", redditWatchName(item), item.referenceNumber];
  if (item.year) titleParts.push(String(item.year));

  const inclusion = item.box && item.papers
    ? "Box & Papers"
    : item.box
      ? "Box"
      : item.papers
        ? "Papers"
        : "";
  return `${titleParts.filter(Boolean).join(" ")}${inclusion ? ` (${inclusion})` : ""}`;
}

export function buildRedditFirstComment(
  item: RedditListingFields,
  formatCurrency: (value: number) => string,
  descriptionOverride = item.description?.trim() ?? "",
) {
  const lines = [
    `**${redditWatchName(item)}**`,
    "",
    `- Reference: ${item.referenceNumber}`,
    ...(item.year ? [`- Year: ${item.year}`] : []),
    `- Condition: ${item.condition}`,
    `- Box & papers: ${boxAndPapers(item)}`,
  ];
  const description = descriptionOverride.trim();
  if (description) lines.push("", description);

  lines.push(
    "",
    item.listPrice != null && item.listPrice > 0
      ? `**Asking price: ${formatCurrency(item.listPrice)}**`
      : "**Asking price:** Add your price before posting.",
    "",
    "Add your shipping and payment terms before posting.",
    "",
    "Please comment before PM. Thanks for looking!",
  );
  return lines.join("\n");
}

export function normalizeSubreddit(value: string) {
  return value.trim().replace(/^r\//i, "").replace(/[^a-zA-Z0-9_]/g, "");
}
