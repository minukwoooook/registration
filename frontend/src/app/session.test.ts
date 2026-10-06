import { afterEach, describe, expect, it } from "vitest";
import { getUserId, initUserIdFromUrl, setUserId } from "./session";

function at(url: string) {
  window.history.replaceState(null, "", url);
  initUserIdFromUrl();
}

describe("session (user ID kept in memory, D4 · ADR-0022)", () => {
  afterEach(() => {
    setUserId(null);
    window.history.replaceState(null, "", "/");
  });

  it("takes the user ID from the ?userId= query parameter", () => {
    at("/overview?userId=pm01&x=1");
    expect(getUserId()).toBe("pm01");
  });

  it("removes the user ID from the address, keeping the rest", () => {
    at("/projects/3?userId=pm01&tab=a#h");
    expect(window.location.pathname).toBe("/projects/3");
    expect(window.location.search).toBe("?tab=a");
    expect(window.location.hash).toBe("#h");
  });

  it("has no user when the parameter is missing", () => {
    at("/overview?x=1");
    expect(getUserId()).toBeNull();
    expect(window.location.search).toBe("?x=1");
  });

  it("treats an empty parameter as no user", () => {
    at("/overview?userId=");
    expect(getUserId()).toBeNull();
  });
});
