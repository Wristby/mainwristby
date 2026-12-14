import { describe, expect, it } from "vitest";
import {
  getClientDirectoryPath,
  getClientDirectoryReturnPath,
  getClientDirectoryTab,
  getClientProfilePath,
} from "./client-directory-navigation";

describe("client directory navigation", () => {
  it("defaults direct directory visits to Clients", () => {
    expect(getClientDirectoryTab("")).toBe("client");
    expect(getClientDirectoryPath(getClientDirectoryTab("")).toString()).toBe("/clients");
  });

  it("keeps the selected directory tab in navigation paths", () => {
    expect(getClientDirectoryPath("dealer")).toBe("/clients?tab=dealer");
    expect(getClientProfilePath(12, "dealer")).toBe("/clients/12?returnTab=dealer");
    expect(getClientDirectoryReturnPath("?returnTab=dealer")).toBe("/clients?tab=dealer");
  });

  it("uses the Clients tab for missing or invalid return tabs", () => {
    expect(getClientDirectoryReturnPath("")).toBe("/clients");
    expect(getClientDirectoryReturnPath("?returnTab=unknown")).toBe("/clients");
  });
});
