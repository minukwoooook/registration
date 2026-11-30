import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { server } from "../mocks/server";
import { AppLayout } from "./AppLayout";
import { setEmbedEntry } from "./session";

const ME = "http://localhost:3000/api/v1/me";

function renderLayout(entry = "/overview") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/overview" element={<p>overview page</p>} />
            <Route path="/embed/registration" element={<p>entry page</p>} />
            <Route path="/registrations/:regId" element={<p>S5 page</p>} />
            <Route path="/systems/:sid" element={<p>S12 page</p>} />
            <Route path="/projects/:pid" element={<p>hub page</p>} />
            <Route path="/projects/:pid/systems/new" element={<p>add page</p>} />
            <Route path="/health" element={<p>health page</p>} />
            <Route path="/admin/systems" element={<p>admin page</p>} />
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
    expect(screen.getByText("Project Systems")).toBeInTheDocument();
    expect(screen.getByText("System Health")).toBeInTheDocument();
    expect(screen.getByText("Add Project")).toBeInTheDocument();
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
    expect(await screen.findByText("We couldn't identify you")).toBeInTheDocument();
    expect(screen.queryByText("overview page")).not.toBeInTheDocument();
  });
});

describe("AppLayout in a System page popup (S5-E · ADR-0037)", () => {
  afterEach(() => setEmbedEntry(null));

  it.each([
    ["/embed/registration?projectCode=P1", "entry page"],
    ["/registrations/31", "S5 page"],
    ["/systems/3?tab=compare", "S12 page"],
  ])("shows %s without the menu or the user", async (path, page) => {
    setEmbedEntry("/embed/registration?projectCode=P1");
    server.use(me(false));
    renderLayout(path);
    expect(await screen.findByText(page)).toBeInTheDocument();
    expect(screen.queryByText("Project Systems")).not.toBeInTheDocument();
    expect(screen.queryByText("김하늘")).not.toBeInTheDocument();
  });

  it.each([
    "/overview",
    "/projects/7",
    "/projects/7/systems/new?revision=5&system=3",
    "/health",
    "/admin/systems",
  ])("does not open %s in the popup", async (path) => {
    setEmbedEntry("/embed/registration?projectCode=P1");
    server.use(me(false));
    renderLayout(path);
    expect(await screen.findByText("This page can't be opened in a pop-up")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "← Back" })).toBeInTheDocument();
    expect(screen.queryByText(/page$/)).not.toBeInTheDocument();
  });
});
