import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { isValidElement, type ReactElement } from "react";
import type { Client } from "@shared/schema";
import Clients from "./clients";
import { filterProfilesByType } from "@/lib/client-directory";
import { ClientDirectoryPanel } from "@/components/clients/client-directory-panel";

const routeState = vi.hoisted(() => ({ search: "", setLocation: vi.fn() }));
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
  useLocation: () => ["/clients", routeState.setLocation],
  useSearch: () => routeState.search,
}));

function findElementPath(
  node: unknown,
  predicate: (element: ReactElement) => boolean,
  ancestors: ReactElement[] = [],
): ReactElement[] | undefined {
  if (Array.isArray(node)) {
    for (const child of node) {
      const path = findElementPath(child, predicate, ancestors);
      if (path) return path;
    }
    return undefined;
  }

  if (!isValidElement(node)) return undefined;

  const element = node as ReactElement;
  const path = [...ancestors, element];
  if (predicate(element)) return path;
  return findElementPath(element.props.children, predicate, path);
}

function dispatchClick(path: ReactElement[]) {
  let propagationStopped = false;
  const event = {
    target: path[path.length - 1],
    currentTarget: null as ReactElement | null,
    stopPropagation: () => { propagationStopped = true; },
  };

  for (const element of [...path].reverse()) {
    event.currentTarget = element;
    element.props.onClick?.(event);
    if (propagationStopped) break;
  }
}

function dispatchKeyDown(path: ReactElement[], key: string) {
  const event = {
    key,
    target: path[path.length - 1],
    currentTarget: null as ReactElement | null,
    preventDefault: vi.fn(),
  };

  for (const element of [...path].reverse()) {
    event.currentTarget = element;
    element.props.onKeyDown?.(event);
  }
}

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

  it("keeps website and Delete activation separate from profile navigation", () => {
    routeState.setLocation.mockClear();
    const onDelete = vi.fn();
    const panel = ClientDirectoryPanel({
      profileType: "client",
      profiles: [{
        id: 11,
        name: "Mara Ellison",
        type: "client",
        website: "mara.example.test",
      } as Client],
      search: "",
      onSearchChange: vi.fn(),
      isLoading: false,
      isError: false,
      onRetry: vi.fn(),
      onDelete,
      isDeleting: false,
    });

    const websitePath = findElementPath(panel, (element) => element.type === "a");
    expect(websitePath).toBeDefined();
    const website = websitePath![websitePath!.length - 1];
    expect(website.props.href).toBe("https://mara.example.test");
    expect(website.props.target).toBe("_blank");
    for (const key of ["Enter", " "]) dispatchKeyDown(websitePath!, key);
    dispatchClick(websitePath!);
    expect(routeState.setLocation).not.toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();

    const deletePath = findElementPath(
      panel,
      (element) => element.props["aria-label"] === "Delete Mara Ellison",
    );
    expect(deletePath).toBeDefined();
    for (const key of ["Enter", " "]) dispatchKeyDown(deletePath!, key);
    dispatchClick(deletePath!);
    expect(onDelete).toHaveBeenCalledOnce();
    expect(onDelete).toHaveBeenCalledWith(11, "Mara Ellison", "client");
    expect(routeState.setLocation).not.toHaveBeenCalled();
  });
});
