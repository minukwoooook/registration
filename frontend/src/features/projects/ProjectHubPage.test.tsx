import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import type { Hub } from "../../api/types";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { CARD, LOOKUPS } from "../../test/projectFixtures";
import { ProjectHubPage } from "./ProjectHubPage";

const HUB: Hub = {
  project: CARD,
  revisions: [{ id: 11, name: "EVT1", mto: "2026-07-22", milestones: [] }],
  commonSystems: [],
  revisionMatrix: [],
  recommendedOnly: [],
};

function show(hub: Hub = HUB) {
  server.use(
    http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
    http.get(`${API}/projects/1/hub`, () => HttpResponse.json(hub)),
  );
  renderAt(
    <Routes>
      <Route path="/projects/:pid" element={<ProjectHubPage />} />
    </Routes>,
    "/projects/1",
  );
}

describe("ProjectHubPage (S3 상세 모드)", () => {
  it("shows the steps, the project card and the Revision columns", async () => {
    show();
    expect(await screen.findByText("A칩")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "← 등록 현황" })).toHaveAttribute("href", "/overview");
    const steps = screen.getAllByRole("listitem").map((s) => s.getAttribute("data-done"));
    expect(steps).toEqual(["true", "true", "false"]);
    expect(screen.getByText("EVT1")).toBeInTheDocument();
    expect(screen.getByText("Project 공통 System")).toBeInTheDocument();
  });

  it("marks the Revision step open when there is no Revision", async () => {
    show({ ...HUB, revisions: [] });
    await screen.findByText("A칩");
    const steps = screen.getAllByRole("listitem").map((s) => s.getAttribute("data-done"));
    expect(steps).toEqual(["true", "false", "false"]);
  });

  it("shows a notice for a missing project", async () => {
    server.use(
      http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
      http.get(`${API}/projects/1/hub`, () =>
        HttpResponse.json(
          { code: "NOT_FOUND", message: "Project가 없습니다", fields: [] },
          { status: 404 },
        ),
      ),
    );
    renderAt(
      <Routes>
        <Route path="/projects/:pid" element={<ProjectHubPage />} />
      </Routes>,
      "/projects/1",
    );
    expect(await screen.findByText("Project가 없습니다")).toBeInTheDocument();
  });
});
