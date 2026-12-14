import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { Client } from "@shared/schema";
import Clients from "./clients";
import { filterProfilesByType } from "@/lib/client-directory";

const routeState = vi.hoisted(() => ({ search: "" }));
const fixtures = [
  { id: 11, name: "Mara Ellison", email: "mara@example.test", type: "client", isVip: true },
  { id: 12, name: "Atelier Horloger", email: "trade@example.test", type: "dealer", isVip: false },
  { id: 13, name: "Sofia Laurent", phone: "+33 1 44 00 00 00", type: "client", isVip: false },
] as unknown as Client[];

vi.mock("@/hooks/use-clients", () => ({
  useClients: () => ({ data: fixtures, isLoading: false, isError: false, refetch: vi.fn() }),
  useCreateClient: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteClient: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/components/legacy-buyer-sync", () => ({ LegacyBuyerSync: () => null }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("wouter", () => ({
  useLocation: () => ["/clients", vi.fn()],
  useSearch: () => routeState.search,
}));

describe("Client & Dealers directory", () => {
  it("filters shared profile records by selected role and searches matching contact details", () => {
    expect((filterProfilesByType(fixtures, "client", "") ?? []).map((profile) => profile.id)).toEqual([11, 13]);
    expect((filterProfilesByType(fixtures, "dealer", "") ?? []).map((profile) => profile.id)).toEqual([12]);
    expect((filterProfilesByType(fixtures, "dealer", "trade@example") ?? []).map((profile) => profile.id)).toEqual([12]);
    expect(filterProfilesByType(fixtures, "client", "trade@example")).toEqual([]);
  });

  it("renders the requested tabs, active add/search labels, and profile-opening affordance", () => {
    routeState.search = "";
    const html = renderToStaticMarkup(<Clients />);
    expect(html).toContain("Clients &amp; Dealers");
    expect(html).toContain(">Clients");
    expect(html).toContain(">Dealers");
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-label="Profile type"');
    expect(html).toContain('role="tab" aria-selected="true"');
    expect(html).toContain('role="tab" aria-selected="false"');
    expect(html).toContain('role="tabpanel" aria-labelledby=');
    expect(html).toContain('aria-label="Search clients"');
    expect(html).toContain("Search clients...");
    expect(html).toContain("Add Client");
    expect(html).toContain('role="link" tabindex="0" aria-label="Open Mara Ellison profile"');
    expect(html).not.toContain("Atelier Horloger");
  });

  it("restores the Dealers tab from the directory URL", () => {
    routeState.search = "?tab=dealer";
    const html = renderToStaticMarkup(<Clients />);
    expect(html).toContain('role="tab" aria-selected="false"');
    expect(html).toContain('role="tab" aria-selected="true"');
    expect(html).toContain('aria-label="Search dealers"');
    expect(html).toContain("Add Dealer");
    expect(html).toContain("Atelier Horloger");
    expect(html).not.toContain("Mara Ellison");
    routeState.search = "";
  });
});
