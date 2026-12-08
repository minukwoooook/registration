import { afterEach, describe, expect, it, vi } from "vitest";
import { routerBasename, toAppPath } from "./basePath";

describe("basePath (ADR-0045)", () => {
  afterEach(() => vi.unstubAllEnvs());

  describe("served at the root (local, dev)", () => {
    it("leaves the address path as the app path", () => {
      expect(toAppPath("/embed/registration")).toBe("/embed/registration");
      expect(toAppPath("/")).toBe("/");
    });

    it("gives the router the root as basename", () => {
      expect(routerBasename()).toBe("/");
    });
  });

  describe("served under /registration/ (company prod)", () => {
    it("removes the base from the address path", () => {
      vi.stubEnv("BASE_URL", "/registration/");
      expect(toAppPath("/registration/embed/registration")).toBe("/embed/registration");
      expect(toAppPath("/registration/")).toBe("/");
      expect(toAppPath("/registration")).toBe("/");
    });

    it("does not treat a longer name as the base", () => {
      vi.stubEnv("BASE_URL", "/registration/");
      expect(toAppPath("/registrations/3")).toBe("/registrations/3");
    });

    it("gives the router the base without its trailing slash", () => {
      vi.stubEnv("BASE_URL", "/registration/");
      expect(routerBasename()).toBe("/registration");
    });
  });
});
