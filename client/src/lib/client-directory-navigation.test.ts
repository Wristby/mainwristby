import { describe, expect, it } from "vitest";
import {
  getClientDirectoryPath,
  getClientDirectoryReturnPath,
  getClientDirectoryScrollPosition,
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
    expect(getClientProfilePath(12, "dealer", 742)).toBe("/clients/12?returnTab=dealer&returnScroll=742");
    expect(getClientDirectoryReturnPath("?returnTab=dealer")).toBe("/clients?tab=dealer");
  });

  it("restores a one-use position for the originating directory tab", () => {
    expect(getClientDirectoryPath("client", 0)).toBe("/clients?restoreScroll=0");
    expect(getClientDirectoryPath("dealer", 742)).toBe("/clients?tab=dealer&restoreScroll=742");
    expect(getClientDirectoryReturnPath("?returnTab=dealer&returnScroll=742")).toBe("/clients?tab=dealer&restoreScroll=742");
    expect(getClientDirectoryScrollPosition("?restoreScroll=742")).toBe(742);
    expect(getClientDirectoryScrollPosition("")).toBeNull();
    expect(getClientDirectoryScrollPosition("?restoreScroll=-1")).toBeNull();
    expect(getClientDirectoryScrollPosition("?restoreScroll=nope")).toBeNull();
  });

  it("uses the Clients tab for missing or invalid return tabs", () => {
    expect(getClientDirectoryReturnPath("")).toBe("/clients");
    expect(getClientDirectoryReturnPath("?returnTab=unknown")).toBe("/clients");
  });
});
