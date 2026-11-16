import { act, render } from "@testing-library/react";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setEmbedEntry } from "./session";
import { useRouteNotifier } from "./useRouteNotifier";

function Shell() {
  useRouteNotifier();
  return <Outlet />;
}

function renderAt(entry: string) {
  const router = createMemoryRouter(
    [
      {
        element: <Shell />,
        children: [
          { path: "/overview", element: <p>o</p> },
          { path: "/health", element: <p>h</p> },
        ],
      },
    ],
    { initialEntries: [entry] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe("useRouteNotifier (ADR-0022)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    setEmbedEntry(null);
  });

  it("tells the parent window the current path on every route change", async () => {
    const post = vi.spyOn(window.parent, "postMessage").mockImplementation(() => {});
    const router = renderAt("/overview?team=mine");
    const origin = window.location.origin;
    expect(post).toHaveBeenLastCalledWith(
      { type: "reg:route", path: "/overview?team=mine" },
      origin,
    );

    await act(() => router.navigate("/health"));
    expect(post).toHaveBeenLastCalledWith({ type: "reg:route", path: "/health" }, origin);
  });

  it("sends only to the portal origin when it is configured", () => {
    vi.stubEnv("VITE_PORTAL_ORIGIN", "https://portal.example.com");
    const post = vi.spyOn(window.parent, "postMessage").mockImplementation(() => {});
    renderAt("/overview");
    expect(post).toHaveBeenLastCalledWith(
      { type: "reg:route", path: "/overview" },
      "https://portal.example.com",
    );
  });

  it("tells nothing in a System page popup, whose parent is not the portal (ADR-0037)", async () => {
    setEmbedEntry("/embed/registration?projectCode=P1&systemCode=S1");
    const post = vi.spyOn(window.parent, "postMessage").mockImplementation(() => {});
    const router = renderAt("/overview");
    await act(() => router.navigate("/health"));
    expect(post).not.toHaveBeenCalled();
  });
});
