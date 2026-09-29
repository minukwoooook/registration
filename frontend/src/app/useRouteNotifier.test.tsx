import { act, render } from "@testing-library/react";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useRouteNotifier } from "./useRouteNotifier";

function Shell() {
  useRouteNotifier();
  return <Outlet />;
}

describe("useRouteNotifier", () => {
  afterEach(() => vi.restoreAllMocks());

  it("tells the parent window the current path on every route change", async () => {
    const post = vi.spyOn(window.parent, "postMessage").mockImplementation(() => {});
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
      { initialEntries: ["/overview?team=mine"] },
    );
    render(<RouterProvider router={router} />);
    expect(post).toHaveBeenLastCalledWith({ type: "reg:route", path: "/overview?team=mine" }, "*");

    await act(() => router.navigate("/health"));
    expect(post).toHaveBeenLastCalledWith({ type: "reg:route", path: "/health" }, "*");
  });
});
