import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { Client, InventoryItem } from "@shared/schema";
import type { ReactNode } from "react";
import ClientDetail from "./client-detail";

const state = vi.hoisted(() => ({
  clients: [] as Client[],
  inventory: [] as InventoryItem[],
  clientsError: false,
  inventoryError: false,
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    data: queryKey[0] === "/api/clients" ? state.clients : state.inventory,
    isLoading: false,
    isError: queryKey[0] === "/api/clients" ? state.clientsError : state.inventoryError,
  }),
}));
vi.mock("wouter", () => ({
  useParams: () => ({ id: "12" }),
  useLocation: () => ["/clients/12", vi.fn()],
  useSearch: () => "",
  Link: ({ href, children, ...props }: { href: string; children: ReactNode }) =>
    <a href={href} {...props}>{children}</a>,
}));
vi.mock("@/hooks/use-clients", () => ({
  useUpdateClient: () => ({ mutate: vi.fn() }),
  useDeleteClient: () => ({ mutate: vi.fn() }),
}));
vi.mock("@/lib/queryClient", () => ({ queryClient: { invalidateQueries: vi.fn() } }));
// History/summary tests isolate the independently tested privacy controls.
vi.mock("@/components/retention-controls", () => ({
  ClientRetentionDialog: ({ clientId }: { clientId: number }) =>
    <button aria-label={`Privacy preview for client ${clientId}`}>Privacy preview</button>,
}));

const watch = (id: number, extra = {}) => ({
  id, brand: "Fixture", model: `Watch-${id}`, referenceNumber: `REF-${id}`,
  purchasePrice: 100000, salePrice: 123456, soldDate: "2026-10-21",
  status: "sold", clientId: null, buyerId: null, ...extra,
} as unknown as InventoryItem);
const render = () => renderToStaticMarkup(<ClientDetail />);
const summary = (html: string, id: string) =>
  html.match(new RegExp(`data-testid="client-summary-${id}">([^<]*)</p>`))?.[1];
const sections = (html: string) => ({
  sales: html.split("Watches sold to this client")[1]?.split("Watches bought from this client")[0] ?? "",
  purchases: html.split("Watches bought from this client")[1] ?? "",
});

beforeEach(() => {
  state.clients = [{ id: 12, name: "Renamed client", type: "client", isVip: false } as Client];
  state.inventory = [];
  state.clientsError = false;
  state.inventoryError = false;
});

describe("client watch histories", () => {
  it("shows buyer-only sales by buyerId even after a rename, with date, exact amount and links", () => {
    state.inventory = [watch(1, { buyerId: 12, soldTo: "Old name" }), watch(2, { buyerId: 99 })];
    const { sales, purchases } = sections(render());
    expect(sales).toContain("Watch-1");
    expect(sales).toContain('href="/inventory/1"');
    expect(sales).toContain("21 Oct 2026");
    expect(sales).toContain("1.234,56");
    expect(sales).not.toContain("Watch-2");
    expect(purchases).toContain("No watches bought from this client yet.");
  });

  it("preserves seller-only purchase history separately", () => {
    state.inventory = [watch(1, { clientId: 12, buyerId: 99 })];
    const { sales, purchases } = sections(render());
    expect(sales).toContain("No watches sold to this client yet.");
    expect(purchases).toContain("Watch-1");
    expect(purchases).toContain('href="/inventory/1"');
    expect(purchases).toContain("1.000");
  });

  it("shows both roles independently, including the same watch in each when applicable", () => {
    state.inventory = [watch(1, { clientId: 12 }), watch(2, { buyerId: 12 }), watch(3, { clientId: 12, buyerId: 12 })];
    const { sales, purchases } = sections(render());
    expect(sales).toContain("Watch-2");
    expect(sales).toContain("Watch-3");
    expect(sales).not.toContain("Watch-1");
    expect(purchases).toContain("Watch-1");
    expect(purchases).toContain("Watch-3");
    expect(purchases).not.toContain("Watch-2");
    expect(summary(render(), "purchase-count")).toBe("2");
    expect(summary(render(), "acquisition-count")).toBe("2");
  });

  it("removes a reversed sale from buyer history and summaries without changing seller history", () => {
    state.inventory = [watch(1, { buyerId: 12, clientId: 12 })];
    expect(sections(render()).sales).toContain("Watch-1");
    expect(summary(render(), "purchase-count")).toBe("1");
    expect(summary(render(), "total-spent")).toContain("1.234,56");
    state.inventory[0].status = "in_stock";
    const html = render();
    expect(sections(html).sales).not.toContain("Watch-1");
    expect(sections(html).sales).toContain("No watches sold to this client yet.");
    expect(sections(html).purchases).toContain("Watch-1");
    expect(summary(html, "purchase-count")).toBe("0");
    expect(summary(html, "total-spent")).toContain("0,00");
    expect(summary(html, "acquisition-count")).toBe("1");
    expect(summary(html, "acquisition-value")).toContain("1.000,00");
    expect(state.inventory[0].buyerId).toBe(12);
  });

  it("shows not found for a deleted client without reviving name-only sales", () => {
    state.clients = [];
    state.inventory = [watch(1, { soldTo: "Renamed client" })];
    expect(render()).toContain("Client not found");
    expect(render()).not.toContain("Watch-1");
  });

  it("shows empty histories and excludes legacy name-only sales and same-name clients", () => {
    state.inventory = [watch(1, { soldTo: "Renamed client" }), watch(2, { buyerId: 99, soldTo: "Renamed client" })];
    const before = JSON.stringify(state.inventory);
    const html = render();
    expect(html).toContain("No watches sold to this client yet.");
    expect(html).toContain("No watches bought from this client yet.");
    expect(html).not.toContain("Watch-1");
    expect(html).not.toContain("Watch-2");
    expect(JSON.stringify(state.inventory)).toBe(before);
  });

  it("sorts newest sales first, handles legacy/invalid dates and missing/zero amounts without mutating data", () => {
    state.inventory = [
      watch(1, { buyerId: 12, soldDate: "invalid", dateSold: "2026-01-02", salePrice: null, soldPrice: 120099 }),
      watch(2, { buyerId: 12, soldDate: null, salePrice: null }),
      watch(3, { buyerId: 12, salePrice: 0 }),
    ];
    const html = sections(render()).sales;
    expect(html.indexOf("Watch-3")).toBeLessThan(html.indexOf("Watch-1"));
    expect(html.indexOf("Watch-1")).toBeLessThan(html.indexOf("Watch-2"));
    expect(html).toContain("02 Jan 2026");
    expect(html).toContain("1.200,99");
    expect(html).toContain("0,00");
    expect(html).toContain("Not recorded");
    expect(html).not.toContain("Invalid Date");
    expect(state.inventory.map(item => item.id)).toEqual([1, 2, 3]);
  });

  it("uses a legacy recorded price when modern price is default zero and preserves genuine zeros", () => {
    state.inventory = [
      watch(1, { buyerId: 12, salePrice: 0, soldPrice: 987654 }),
      watch(2, { buyerId: 12, salePrice: 0, soldPrice: null }),
      watch(3, { buyerId: 12, salePrice: 0, soldPrice: 0 }),
      watch(4, { buyerId: 12, salePrice: 123456, soldPrice: 999999 }),
    ];
    const html = sections(render()).sales;
    expect(html).toContain("9.876,54");
    expect(html.match(/>0,00/g)).toHaveLength(2);
    expect(html).toContain("1.234,56");
    expect(html).not.toContain("9.999,99");
  });

  it.each(["clientsError", "inventoryError"] as const)("does not present %s as empty history", key => {
    state[key] = true;
    expect(render()).toContain("Unable to load client history");
    expect(render()).not.toContain("No watches sold");
  });
});

describe("role-specific client summaries", () => {
  it("keeps Client wording on client profiles", () => {
    const html = render();
    expect(html).toContain("Purchases by client");
    expect(html).toContain("Total spent by client");
    expect(html).toContain("Watches acquired from client");
    expect(html).toContain("Watches sold to this client");
    expect(html).toContain("Watches bought from this client");
    expect(html).toContain("Client since");
  });

  it("uses Dealer wording on dealer profiles", () => {
    state.clients = [{ id: 12, name: "Dealer profile", type: "dealer", isVip: false } as Client];
    const html = render();
    expect(html).toContain("Purchases by dealer");
    expect(html).toContain("Total spent by dealer");
    expect(html).toContain("Watches acquired from dealer");
    expect(html).toContain("Watches sold to this dealer");
    expect(html).toContain("Watches bought from this dealer");
    expect(html).toContain("No notes available for this dealer.");
    expect(html).toContain("Dealer since");
    expect(html).not.toContain("Purchases by client");
    expect(html).not.toContain("Total spent by client");
    expect(html).not.toContain("Watches sold to this client");
  });

  it("shows the saved address on the client profile", () => {
    state.clients[0] = {
      ...state.clients[0],
      addressLine1: "Keizersgracht 100",
      addressLine2: "Unit 2",
      city: "Amsterdam",
      state: "",
      postalCode: "1015",
      country: "Netherlands",
    };
    const html = render();
    expect(html).toContain("Address");
    expect(html).toContain("Keizersgracht 100");
    expect(html).toContain("Unit 2");
    expect(html).toContain("Amsterdam, 1015");
  });

  it("shows buyer-only purchases and spending without acquisition value", () => {
    state.inventory = [watch(1, { buyerId: 12, salePrice: 123456 }), watch(2, { buyerId: 12, salePrice: 101 })];
    const html = render();
    expect(summary(html, "purchase-count")).toBe("2");
    expect(summary(html, "total-spent")).toContain("1.235,57");
    expect(summary(html, "acquisition-count")).toBe("0");
    expect(summary(html, "acquisition-value")).toContain("0,00");
  });

  it("shows seller-only acquisitions regardless of status, not client spending", () => {
    state.inventory = [watch(1, { clientId: 12, buyerId: 99, purchasePrice: 100099 }),
      watch(2, { clientId: 12, status: "in_stock", purchasePrice: 102 })];
    const html = render();
    expect(summary(html, "purchase-count")).toBe("0");
    expect(summary(html, "total-spent")).toContain("0,00");
    expect(summary(html, "acquisition-count")).toBe("2");
    expect(summary(html, "acquisition-value")).toContain("1.002,01");
  });

  it("keeps amounts independent for mixed roles and a watch linked in both roles", () => {
    state.inventory = [
      watch(1, { clientId: 12, purchasePrice: 10001 }),
      watch(2, { buyerId: 12, salePrice: 20002 }),
      watch(3, { clientId: 12, buyerId: 12, purchasePrice: 30003, salePrice: 40004 }),
    ];
    const before = JSON.stringify(state.inventory);
    const html = render();
    expect(summary(html, "purchase-count")).toBe("2");
    expect(summary(html, "total-spent")).toContain("600,06");
    expect(summary(html, "acquisition-count")).toBe("2");
    expect(summary(html, "acquisition-value")).toContain("400,04");
    expect(html).not.toContain("Total Transactions");
    expect(JSON.stringify(state.inventory)).toBe(before);
  });

  it("ignores unlinked names, other buyers and non-sold buyer links", () => {
    state.inventory = [
      watch(1, { soldTo: "Renamed client" }),
      watch(2, { soldTo: "Renamed client", buyerId: 99, clientId: 99 }),
      watch(3, { buyerId: 12, status: "in_stock" }),
    ];
    const html = render();
    expect(summary(html, "purchase-count")).toBe("0");
    expect(summary(html, "total-spent")).toContain("0,00");
    expect(summary(html, "acquisition-count")).toBe("0");
    expect(summary(html, "acquisition-value")).toContain("0,00");
  });

  it("shows zero counts and amounts for an empty client", () => {
    const html = render();
    expect(summary(html, "purchase-count")).toBe("0");
    expect(summary(html, "total-spent")).toContain("0,00");
    expect(summary(html, "acquisition-count")).toBe("0");
    expect(summary(html, "acquisition-value")).toContain("0,00");
    expect(html).not.toContain("excluded from total");
  });

  it("counts missing amounts but labels the subtotal and shares history's legacy price rules", () => {
    state.inventory = [
      watch(1, { buyerId: 12, salePrice: null, soldPrice: null }),
      watch(2, { buyerId: 12, salePrice: null, soldPrice: 101 }),
      watch(3, { buyerId: 12, salePrice: 0, soldPrice: 202 }),
      watch(4, { buyerId: 12, salePrice: 303, soldPrice: 999 }),
      watch(5, { buyerId: 12, salePrice: 0, soldPrice: null }),
    ];
    const html = render();
    expect(summary(html, "purchase-count")).toBe("5");
    expect(summary(html, "total-spent")).toContain("6,06");
    expect(html).toContain("1 sale amount not recorded; excluded from total.");
  });

  it("shows Not recorded instead of zero when every sale amount is missing", () => {
    state.inventory = [
      watch(1, { buyerId: 12, salePrice: null, soldPrice: null }),
      watch(2, { buyerId: 12, salePrice: undefined, soldPrice: undefined }),
    ];
    const html = render();
    expect(summary(html, "purchase-count")).toBe("2");
    expect(summary(html, "total-spent")).toBe("Not recorded");
    expect(html).toContain("2 sale amounts not recorded; excluded from total.");
  });

  it("treats an explicitly recorded zero as an amount, not as missing", () => {
    state.inventory = [watch(1, { buyerId: 12, salePrice: 0, soldPrice: null })];
    const html = render();
    expect(summary(html, "purchase-count")).toBe("1");
    expect(summary(html, "total-spent")).toContain("0,00");
    expect(html).not.toContain("excluded from total");
  });
});
