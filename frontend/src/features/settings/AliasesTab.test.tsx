import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { ProjectTeams } from "../../api/types";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { LOOKUPS } from "../../test/projectFixtures";
import { AliasesTab } from "./AliasesTab";

const ROWS: ProjectTeams[] = [
  { projectId: 1, code: "A1", name: "Alpha", teams: ["SOC_DEV"], aliases: [] },
  {
    projectId: 2,
    code: "B1",
    name: "Beta",
    teams: ["VERIFY"],
    aliases: [{ teamCode: "VERIFY", alias: "베타" }],
  },
];

function base() {
  server.use(
    http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
    http.get(`${API}/admin/aliases`, () => HttpResponse.json(ROWS)),
  );
}

describe("AliasesTab (S11 팀별 과제명 · 관련 팀)", () => {
  it("lists every project with its teams and aliases", async () => {
    base();
    renderAt(<AliasesTab />);
    const beta = (await screen.findByText("Beta")).closest("tr")!;
    expect(within(beta).getByText("검증팀: 베타")).toBeInTheDocument();
  });

  it("saves only the projects that changed", async () => {
    base();
    let body: unknown;
    server.use(
      http.put(`${API}/admin/aliases`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(ROWS);
      }),
    );
    renderAt(<AliasesTab />);
    const alpha = (await screen.findByText("Alpha")).closest("tr")!;
    await userEvent.click(within(alpha).getByRole("button", { name: "A1 과제명 편집" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("SoC개발팀 과제명"), "알파");
    await userEvent.click(within(dialog).getByRole("button", { name: "확인" }));
    expect(within(alpha).getByText("SoC개발팀: 알파")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "변경 저장 (1건)" }));
    await waitFor(() =>
      expect(body).toEqual({
        projects: [
          {
            projectId: 1,
            teams: ["SOC_DEV"],
            aliases: [{ teamCode: "SOC_DEV", alias: "알파" }],
          },
        ],
      }),
    );
  });
});
