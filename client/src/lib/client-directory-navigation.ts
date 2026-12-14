export type ClientDirectoryTab = "client" | "dealer";

export function getClientDirectoryTab(search: string): ClientDirectoryTab {
  return new URLSearchParams(search).get("tab") === "dealer" ? "dealer" : "client";
}

export function getClientDirectoryPath(tab: ClientDirectoryTab): string {
  return tab === "dealer" ? "/clients?tab=dealer" : "/clients";
}

export function getClientProfilePath(id: number, tab: ClientDirectoryTab): string {
  return `/clients/${id}?returnTab=${tab}`;
}

export function getClientDirectoryReturnPath(search: string): string {
  const returnTab = new URLSearchParams(search).get("returnTab");
  return getClientDirectoryPath(returnTab === "dealer" ? "dealer" : "client");
}
