import { afterEach, describe, expect, it, vi } from "vitest";
import { overviewUrl, rememberOverview } from "./overviewReturn";

afterEach(() => {
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("overview return link", () => {
  it("defaults to the plain list", () => {
    expect(overviewUrl()).toBe("/overview");
  });

  it("returns to the last list with its filters, sort and scroll", () => {
    rememberOverview("/overview?team=all&sort=incomplete&scroll=420");
    expect(overviewUrl()).toBe("/overview?team=all&sort=incomplete&scroll=420");
  });

  it("ignores anything that is not the list", () => {
    rememberOverview("/projects/1");
    expect(overviewUrl()).toBe("/overview");
  });

  it("works without storage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    rememberOverview("/overview?team=all");
    expect(overviewUrl()).toBe("/overview");
  });
});
