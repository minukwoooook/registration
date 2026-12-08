import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getEmbedEntry,
  getUserId,
  initEmbedFromUrl,
  initUserIdFromUrl,
  isEmbedded,
  setEmbedEntry,
  setUserId,
} from "./session";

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

describe("embed mode (S5-E · ADR-0037)", () => {
  afterEach(() => {
    setUserId(null);
    setEmbedEntry(null);
    vi.unstubAllEnvs();
    window.history.replaceState(null, "", "/");
  });

  it("starts when the page opens at /embed/, keeping the entry without the user ID", () => {
    window.history.replaceState(null, "", "/embed/registration?projectCode=P1&userId=pm01");
    initUserIdFromUrl();
    initEmbedFromUrl();
    expect(isEmbedded()).toBe(true);
    expect(getEmbedEntry()).toBe("/embed/registration?projectCode=P1");
    expect(getUserId()).toBe("pm01");
  });

  it("starts under the serving base, keeping the entry as an app path (ADR-0045)", () => {
    vi.stubEnv("BASE_URL", "/registration/");
    window.history.replaceState(
      null,
      "",
      "/registration/embed/registration?projectCode=P1&userId=pm01",
    );
    initUserIdFromUrl();
    initEmbedFromUrl();
    expect(isEmbedded()).toBe(true);
    expect(getEmbedEntry()).toBe("/embed/registration?projectCode=P1");
  });

  it("is off under the serving base for any other first address (ADR-0045)", () => {
    vi.stubEnv("BASE_URL", "/registration/");
    window.history.replaceState(null, "", "/registration/registrations/3?userId=pm01");
    initUserIdFromUrl();
    initEmbedFromUrl();
    expect(isEmbedded()).toBe(false);
  });

  it("is off for any other first address", () => {
    window.history.replaceState(null, "", "/registrations/3?userId=pm01");
    initUserIdFromUrl();
    initEmbedFromUrl();
    expect(isEmbedded()).toBe(false);
    expect(getEmbedEntry()).toBeNull();
  });
});
