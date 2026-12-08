import { afterEach, describe, expect, it, vi } from "vitest";
import { createRouter } from "./router";

describe("createRouter (ADR-0045)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    window.history.replaceState(null, "", "/");
  });

  it("serves the app routes under the serving base", async () => {
    vi.stubEnv("BASE_URL", "/registration/");
    window.history.replaceState(null, "", "/registration/overview");
    const router = createRouter();
    expect(router.basename).toBe("/registration");
    expect(router.state.matches.at(-1)?.route.path).toBe("/overview");
    await router.navigate("/health");
    expect(window.location.pathname).toBe("/registration/health");
    expect(router.state.matches.at(-1)?.route.path).toBe("/health");
    router.dispose();
  });

  it("serves at the root when there is no base", async () => {
    window.history.replaceState(null, "", "/overview");
    const router = createRouter();
    expect(router.state.matches.at(-1)?.route.path).toBe("/overview");
    await router.navigate("/health");
    expect(window.location.pathname).toBe("/health");
    router.dispose();
  });
});
