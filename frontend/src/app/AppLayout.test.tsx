import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import { server } from "../mocks/server";
import { AppLayout } from "./AppLayout";

const ME = "http://localhost:3000/api/v1/me";

function renderLayout() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/overview"]}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/overview" element={<p>overview page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const me = (isAdmin: boolean) =>
  http.get(ME, () =>
    HttpResponse.json({
      userId: isAdmin ? "adm01" : "pm01",
      name: isAdmin ? "박서연" : "김하늘",
      teamCode: "T",
      teamName: isAdmin ? "설계시스템팀" : "SoC개발팀",
      isAdmin,
    }),
  );

describe("AppLayout", () => {
  it("shows the PM's name and team, the PM menu, and no ADMIN menu", async () => {
    server.use(me(false));
    renderLayout();
    expect(await screen.findByText("김하늘")).toBeInTheDocument();
    expect(screen.getByText("SoC개발팀")).toBeInTheDocument();
    expect(screen.getByText("Project System 현황")).toBeInTheDocument();
    expect(screen.getByText("시스템 현황")).toBeInTheDocument();
    expect(screen.getByText("Project 추가")).toBeInTheDocument();
    expect(screen.queryByText("ADMIN ▾")).not.toBeInTheDocument();
    expect(screen.getByText("overview page")).toBeInTheDocument();
  });

  it("puts the page in the centred content column with the user's initial in an avatar", async () => {
    server.use(me(false));
    renderLayout();
    expect(await screen.findByText("김", { selector: ".reg-avatar" })).toBeInTheDocument();
    expect(screen.getByText("overview page").closest(".reg-main")).not.toBeNull();
  });

  it("shows the ADMIN menu to an ADMIN", async () => {
    server.use(me(true));
    renderLayout();
    expect(await screen.findByText("박서연")).toBeInTheDocument();
    expect(screen.getByText("ADMIN ▾")).toBeInTheDocument();
  });

  it("shows a notice instead of the app when the user is unknown", async () => {
    server.use(
      http.get(ME, () =>
        HttpResponse.json(
          { code: "UNAUTHENTICATED", message: "사용자 정보를 확인할 수 없습니다", fields: [] },
          { status: 401 },
        ),
      ),
    );
    renderLayout();
    expect(await screen.findByText("사용자 정보를 확인할 수 없습니다")).toBeInTheDocument();
    expect(screen.queryByText("overview page")).not.toBeInTheDocument();
  });
});
