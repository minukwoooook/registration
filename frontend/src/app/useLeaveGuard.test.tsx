import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, Link, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { useLeaveGuard } from "./useLeaveGuard";

function Editor({ dirty }: { dirty: boolean }) {
  useLeaveGuard(dirty);
  return <Link to="/elsewhere">떠나기</Link>;
}

function setup(dirty: boolean) {
  const router = createMemoryRouter(
    [
      { path: "/edit", element: <Editor dirty={dirty} /> },
      { path: "/elsewhere", element: <p>다른 화면</p> },
    ],
    { initialEntries: ["/edit"] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe("useLeaveGuard", () => {
  it("lets you leave freely when nothing is unsaved", async () => {
    setup(false);
    await userEvent.click(screen.getByText("떠나기"));
    expect(await screen.findByText("다른 화면")).toBeInTheDocument();
  });

  it("asks before leaving with unsaved changes, and stays on cancel", async () => {
    const router = setup(true);
    await userEvent.click(screen.getByText("떠나기"));
    expect(
      await screen.findByRole("dialog", { name: "You have unsaved changes" }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(router.state.location.pathname).toBe("/edit");
  });

  it("with allowSearchChange, a change of only the query (a tab kept in the URL) is not leaving", async () => {
    function Tabs() {
      useLeaveGuard(true, { allowSearchChange: true });
      return (
        <>
          <Link to="/edit?tab=b">다른 탭</Link>
          <Link to="/elsewhere">떠나기</Link>
        </>
      );
    }
    const router = createMemoryRouter(
      [
        { path: "/edit", element: <Tabs /> },
        { path: "/elsewhere", element: <p>다른 화면</p> },
      ],
      { initialEntries: ["/edit"] },
    );
    render(<RouterProvider router={router} />);
    await userEvent.click(screen.getByText("다른 탭"));
    expect(router.state.location.search).toBe("?tab=b");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.click(screen.getByText("떠나기"));
    expect(
      await screen.findByRole("dialog", { name: "You have unsaved changes" }),
    ).toBeInTheDocument();
  });

  it("leaves when confirmed", async () => {
    setup(true);
    await userEvent.click(screen.getByText("떠나기"));
    await userEvent.click(await screen.findByRole("button", { name: "Leave without saving" }));
    expect(await screen.findByText("다른 화면")).toBeInTheDocument();
  });
});
