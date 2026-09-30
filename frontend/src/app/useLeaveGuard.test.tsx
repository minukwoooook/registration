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
      await screen.findByRole("dialog", { name: "저장하지 않은 변경이 있습니다" }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "계속 편집" }));
    expect(router.state.location.pathname).toBe("/edit");
  });

  it("leaves when confirmed", async () => {
    setup(true);
    await userEvent.click(screen.getByText("떠나기"));
    await userEvent.click(await screen.findByRole("button", { name: "저장하지 않고 떠나기" }));
    expect(await screen.findByText("다른 화면")).toBeInTheDocument();
  });
});
