import { describe, expect, it } from "vitest";
import type { Client, InventoryItem, PersonalCollectionWatch } from "@shared/schema";
import { searchApp } from "./global-search";

const inventory = [{
  id: 12,
  brand: "Rolex",
  model: "Datejust",
  referenceNumber: "126234",
  serialNumber: "R123",
  internalSerial: "WB-12",
  status: "in_stock",
  soldTo: null,
  purchasedFrom: "Amsterdam Dealer",
  notes: "Blue dial",
  listingTitle: null,
  description: null,
} as unknown as InventoryItem];

const clients = [{
  id: 7,
  name: "Alex Buyer",
  email: "alex@example.com",
  phone: null,
  socialHandle: null,
  website: null,
  city: "Amsterdam",
  country: "Netherlands",
  type: "client",
  notes: null,
}, {
  id: 8,
  name: "Amsterdam Watch Trading",
  email: "trade@example.com",
  phone: null,
  socialHandle: null,
  website: null,
  city: "Amsterdam",
  country: "Netherlands",
  type: "dealer",
  notes: null,
} as unknown as Client];

const personalWatches = [{
  id: 3,
  manufacturer: "Omega",
  model: "Speedmaster",
  referenceNumber: "310.30",
  serialNumber: "OMEGA-3",
  subModel: null,
  condition: "Excellent",
  notes: null,
  acquisitionPlatform: null,
} as unknown as PersonalCollectionWatch];

describe("global app search", () => {
  it("finds inventory by reference, client by contact, and personal watches", () => {
    expect(searchApp("126234", inventory, clients, personalWatches)[0]).toMatchObject({
      title: "Rolex Datejust",
      href: "/inventory/12",
      category: "Inventory",
    });
    expect(searchApp("alex@example.com", inventory, clients, personalWatches)[0]).toMatchObject({
      title: "Alex Buyer",
      href: "/clients/7",
      category: "Client",
    });
    expect(searchApp("trade@example.com", inventory, clients, personalWatches)[0]).toMatchObject({
      title: "Amsterdam Watch Trading",
      href: "/clients/8",
      category: "Dealer",
    });
    expect(searchApp("omega", inventory, clients, personalWatches)[0]).toMatchObject({
      title: "Omega Speedmaster",
      href: "/personal-collection/3",
      category: "Personal Collection",
    });
  });

  it("finds app pages and returns no results for an empty query", () => {
    expect(searchApp("financials", inventory, clients, personalWatches)).toContainEqual(
      expect.objectContaining({ title: "Financials", href: "/financials", category: "Page" }),
    );
    expect(searchApp("   ", inventory, clients, personalWatches)).toEqual([]);
  });
});
