import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import type { Me } from "../api/types";

export const API = "http://localhost:3000/api/v1";

export const PM_ME: Me = {
  userId: "pm01",
  name: "김하늘",
  teamCode: "SOC_DEV",
  teamName: "SoC개발팀",
  isAdmin: false,
};
export const ADMIN_ME: Me = {
  userId: "adm01",
  name: "박서연",
  teamCode: "DESIGN_SYS",
  teamName: "설계시스템팀",
  isAdmin: true,
};

export const meHandler = (me: Me) => http.get(`${API}/me`, () => HttpResponse.json(me));

export function newQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
}

/** Render `ui` at `path` inside a router; `routePath` is the pattern it is mounted on. */
export function renderAt(ui: ReactNode, path = "/", routePath = "*") {
  return render(
    <QueryClientProvider client={newQueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={routePath} element={ui} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
