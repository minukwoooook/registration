import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes, useLocation } from "react-router";
import { describe, expect, it } from "vitest";
import { server } from "../mocks/server";
import { ADMIN_ME, meHandler, PM_ME, renderAt } from "../test/render";
import { AdminLayout, AdminToolbar } from "./AdminLayout";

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

  it("leaves the System 관리 header off S13 API Token 관리 and still blocks a PM there", async () => {
    server.use(meHandler(ADMIN_ME));
    const { unmount } = renderAt(tree, "/admin/api-tokens");
    expect(await screen.findByText("at /admin/api-tokens")).toBeInTheDocument();
    expect(screen.queryByText("System 관리")).not.toBeInTheDocument();
    expect(screen.queryByText("의존 그래프")).not.toBeInTheDocument();
    unmount();
    server.use(meHandler(PM_ME));
    renderAt(tree, "/admin/api-tokens");
    expect(await screen.findByText("권한이 없습니다")).toBeInTheDocument();
  });

  it("shows the ADMIN page and the switch buttons to an ADMIN", async () => {
    server.use(meHandler(ADMIN_ME));
    renderAt(tree, "/admin/settings");
    expect(await screen.findByText("at /admin/settings")).toBeInTheDocument();
    for (const label of ["System 목록", "의존 그래프", "기본 구성", "기준 정보"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it("titles the ADMIN screens and takes page actions into the title row", async () => {
    server.use(meHandler(ADMIN_ME));
    renderAt(
      <Routes>
        <Route element={<AdminLayout />}>
          <Route
            path="/admin/*"
            element={
              <AdminToolbar>
                <button>+ System</button>
              </AdminToolbar>
            }
          />
        </Route>
      </Routes>,
      "/admin/systems",
    );
    const title = await screen.findByRole("heading", { name: "System 관리" });
    const row = title.closest("[data-admin-header]") as HTMLElement;
    expect(within(row).getByRole("button", { name: "+ System" })).toBeInTheDocument();
    // Narrow: the row wraps as a whole instead of squeezing the title (style.md → 반응형).
    expect(row).toHaveClass("reg-card-head");
  });

  it("has no switch buttons inside a System (S8 has its own header)", async () => {
    server.use(meHandler(ADMIN_ME));
    renderAt(tree, "/admin/systems/5");
    expect(await screen.findByText("at /admin/systems/5")).toBeInTheDocument();
    expect(screen.queryByText("의존 그래프")).not.toBeInTheDocument();
  });

  it("switch buttons move between ADMIN screens", async () => {
    server.use(meHandler(ADMIN_ME));
    renderAt(tree, "/admin/settings");
    await userEvent.click(await screen.findByText("의존 그래프"));
    expect(await screen.findByText("at /admin/graph")).toBeInTheDocument();
  });
});
