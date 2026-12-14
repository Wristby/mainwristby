export type ClientDirectoryTab = "client" | "dealer";

function readScrollPosition(search: string, key: string): number | null {
  const rawValue = new URLSearchParams(search).get(key);
  if (rawValue === null || rawValue.trim() === "") return null;
  const value = Number(rawValue);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
}

export function getClientDirectoryTab(search: string): ClientDirectoryTab {
  return new URLSearchParams(search).get("tab") === "dealer" ? "dealer" : "client";
}

export function getClientDirectoryScrollPosition(search: string): number | null {
  return readScrollPosition(search, "restoreScroll");
}

export function getClientDirectoryPath(tab: ClientDirectoryTab, restoreScroll?: number): string {
  const params = new URLSearchParams();
  if (tab === "dealer") params.set("tab", "dealer");
  if (restoreScroll !== undefined && Number.isFinite(restoreScroll) && restoreScroll >= 0) {
    params.set("restoreScroll", String(Math.floor(restoreScroll)));
  }
  const query = params.toString();
  return query ? `/clients?${query}` : "/clients";
}

export function getClientProfilePath(id: number, tab: ClientDirectoryTab, returnScroll?: number): string {
  const params = new URLSearchParams({ returnTab: tab });
  if (returnScroll !== undefined && Number.isFinite(returnScroll) && returnScroll >= 0) {
    params.set("returnScroll", String(Math.floor(returnScroll)));
  }
  return `/clients/${id}?${params.toString()}`;
}

export function getClientDirectoryReturnPath(search: string): string {
  const params = new URLSearchParams(search);
  const returnTab = params.get("returnTab") === "dealer" ? "dealer" : "client";
  const returnScroll = readScrollPosition(search, "returnScroll");
  return getClientDirectoryPath(returnTab, returnScroll ?? undefined);
}
