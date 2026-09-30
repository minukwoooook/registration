import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useLocation } from "react-router";
import { describe, expect, it } from "vitest";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { SettingsPage } from "./SettingsPage";

function WithUrl() {
  return (
    <>
      <SettingsPage />
      <p data-testid="url">{useLocation().search}</p>
    </>
  );
}

describe("SettingsPage (S11)", () => {
  it("opens the tab named in ?tab= and keeps the tab in the URL", async () => {
    server.use(
      http.get(`${API}/admin/codes`, () => HttpResponse.json([])),
      http.get(`${API}/admin/subcat-types`, () => HttpResponse.json([])),
    );
    renderAt(<WithUrl />, "/admin/settings?tab=codes");
    expect(screen.getByRole("tab", { name: "코드", selected: true })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Sub Category 타입" }));
    expect(screen.getByTestId("url")).toHaveTextContent("?tab=subcat");
  });

  it("defaults to the Sub Category tab and lists all four tabs", () => {
    server.use(http.get(`${API}/admin/subcat-types`, () => HttpResponse.json([])));
    renderAt(<SettingsPage />, "/admin/settings");
    expect(
      screen.getByRole("tab", { name: "Sub Category 타입", selected: true }),
    ).toBeInTheDocument();
    for (const name of ["Project 확장 속성", "팀별 과제명 · 관련 팀", "코드"]) {
      expect(screen.getByRole("tab", { name })).toBeInTheDocument();
    }
  });
});
