import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes, useLocation } from "react-router";
import { describe, expect, it } from "vitest";
import { server } from "../mocks/server";
import { ADMIN_ME, meHandler, PM_ME, renderAt } from "../test/render";
import { AdminLayout } from "./AdminLayout";

function Where() {
  return <p>at {useLocation().pathname}</p>;
}

const tree = (
  <Routes>
    <Route element={<AdminLayout />}>
      <Route path="/admin/*" element={<Where />} />
    </Route>
  </Routes>
);

describe("AdminLayout", () => {
  it("shows the no-permission screen to a PM", async () => {
    server.use(meHandler(PM_ME));
    renderAt(tree, "/admin/settings");
    expect(await screen.findByText("권한이 없습니다")).toBeInTheDocument();
    expect(screen.queryByText(/^at /)).not.toBeInTheDocument();
  });

  it("shows the ADMIN page and the switch buttons to an ADMIN", async () => {
    server.use(meHandler(ADMIN_ME));
    renderAt(tree, "/admin/settings");
    expect(await screen.findByText("at /admin/settings")).toBeInTheDocument();
    for (const label of ["System 목록", "의존 그래프", "기본 구성", "기준 정보"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it("switch buttons move between ADMIN screens", async () => {
    server.use(meHandler(ADMIN_ME));
    renderAt(tree, "/admin/settings");
    await userEvent.click(await screen.findByText("의존 그래프"));
    expect(await screen.findByText("at /admin/graph")).toBeInTheDocument();
  });
});
