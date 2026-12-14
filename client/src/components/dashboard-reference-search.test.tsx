import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { InventoryItem } from "@shared/schema";
import { DashboardReferenceSearch } from "./dashboard-reference-search";

vi.mock("wouter", () => ({
  useLocation: () => ["/", vi.fn()],
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

vi.mock("@/hooks/use-clients", () => ({
  useClients: () => ({ data: [], isLoading: false, isError: false }),
}));

describe("dashboard search shell", () => {
  it("labels the search accessibly without listing all inventory before typing", () => {
    const html = renderToStaticMarkup(<DashboardReferenceSearch watches={[{ id: 1, brand: "Rolex", model: "Explorer", referenceNumber: "124270", serialNumber: null, status: "sold" } as InventoryItem]}/>);
    expect(html).toContain("aria-label=\"Inventory, Clients &amp; Dealers search\"");
    expect(html).toContain("Search watches by brand, model, reference, or serial number");
    expect(html).toContain("Search category");
    expect(html).toContain("Clients &amp; Dealers");
    expect(html).toContain("aria-label=\"Inventory, Clients &amp; Dealers search\"");
    expect(html).not.toContain("Search watches by keyword or ask AI about inventory");
    expect(html).toContain("role=\"search\"");
    expect(html).toContain("aria-live=\"polite\"");
    expect(html).toContain("placeholder=\"Search watches by brand, reference, or serial…\"");
    expect(html).not.toContain("href=\"/inventory/1\"");
  });
  it("does not claim no matches when inventory could not be loaded", () => {
    const html = renderToStaticMarkup(<DashboardReferenceSearch watches={[]} unavailable/>);
    expect(html).toContain("Inventory could not be loaded");
    expect(html).toContain("disabled");
    expect(html).not.toContain("No watches found");
  });
});
