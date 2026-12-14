import type { Client, InventoryItem, PersonalCollectionWatch } from "@shared/schema";

export type GlobalSearchResult = {
  id: string;
  title: string;
  detail: string;
  href: string;
  category: string;
};

const PAGE_RESULTS = [
  { title: "Dashboard", detail: "Overview and quick actions", href: "/" },
  { title: "Inventory", detail: "Watch stock and records", href: "/inventory" },
  { title: "Clients & Dealers", detail: "Search client and dealer profiles", href: "/clients" },
  { title: "Financials", detail: "Sales proceeds and profit", href: "/financials" },
  { title: "Payments", detail: "Credit and payment tracking", href: "/payments" },
  { title: "Analytics", detail: "Business performance", href: "/analytics" },
  { title: "Dealer's Notebook", detail: "Saved reviews and notes", href: "/dealers-notebook" },
  { title: "Personal Collection", detail: "Privately owned watches", href: "/personal-collection" },
  { title: "Warranties", detail: "Warranty records", href: "/warranties" },
  { title: "Returns", detail: "Return cases", href: "/returns" },
  { title: "Sales Patterns", detail: "Monthly sales trends", href: "/sales-patterns" },
  { title: "Watch Universe", detail: "Brand and model overview", href: "/watch-universe" },
  { title: "Admin", detail: "App settings", href: "/admin" },
];

function searchableText(values: unknown[]): string {
  return values
    .filter((value): value is string | number => typeof value === "string" || typeof value === "number")
    .join(" ")
    .toLocaleLowerCase();
}

export function searchApp(
  query: string,
  inventory: readonly InventoryItem[],
  clients: readonly Client[],
  personalWatches: readonly PersonalCollectionWatch[],
): GlobalSearchResult[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  if (!normalizedQuery) return [];

  const results: GlobalSearchResult[] = [];
  const matches = (values: unknown[]) => searchableText(values).includes(normalizedQuery);

  for (const watch of inventory) {
    const title = `${watch.brand} ${watch.model}`.trim();
    if (matches([
      title, watch.referenceNumber, watch.serialNumber, watch.internalSerial,
      watch.status, watch.soldTo, watch.purchasedFrom, watch.notes,
      watch.listingTitle, watch.description,
    ])) {
      results.push({
        id: `inventory-${watch.id}`,
        title: title || `Watch #${watch.id}`,
        detail: [`Ref. ${watch.referenceNumber}`, watch.status.replaceAll("_", " ")].filter(Boolean).join(" · "),
        href: `/inventory/${watch.id}`,
        category: "Inventory",
      });
    }
  }

  for (const client of clients) {
    if (matches([
      client.name, client.email, client.phone, client.socialHandle, client.website,
      client.city, client.country, client.type, client.notes,
    ])) {
      results.push({
        id: `client-${client.id}`,
        title: client.name,
        detail: [client.type, client.email || client.phone].filter(Boolean).join(" · "),
        href: `/clients/${client.id}`,
        category: client.type === "dealer" ? "Dealer" : "Client",
      });
    }
  }

  for (const watch of personalWatches) {
    const title = `${watch.manufacturer} ${watch.model ?? ""}`.trim();
    if (matches([
      title, watch.referenceNumber, watch.serialNumber, watch.subModel,
      watch.condition, watch.notes, watch.acquisitionPlatform,
    ])) {
      results.push({
        id: `personal-${watch.id}`,
        title: title || `Personal watch #${watch.id}`,
        detail: `Personal collection · Ref. ${watch.referenceNumber}`,
        href: `/personal-collection/${watch.id}`,
        category: "Personal Collection",
      });
    }
  }

  for (const page of PAGE_RESULTS) {
    if (matches([page.title, page.detail])) {
      results.push({
        id: `page-${page.href}`,
        title: page.title,
        detail: page.detail,
        href: page.href,
        category: "Page",
      });
    }
  }

  return results.slice(0, 10);
}
