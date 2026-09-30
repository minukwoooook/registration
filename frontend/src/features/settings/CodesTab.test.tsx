import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { CodeGroup } from "../../api/types";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { CodesTab } from "./CodesTab";

const GROUPS: CodeGroup[] = [
  {
    group: "ADMIN_TEAM",
    systemYn: false,
    codes: [{ code: "DESIGN_SYS", name: "설계시스템팀", sortOrder: 1, use: true }],
  },
  {
    group: "SCOPE",
    systemYn: true,
    codes: [
      { code: "P", name: "Project", sortOrder: 1, use: true },
      { code: "PR", name: "Project · Revision", sortOrder: 2, use: true },
    ],
  },
];

describe("CodesTab", () => {
  it("shows a system group read-only", async () => {
    server.use(http.get(`${API}/admin/codes`, () => HttpResponse.json(GROUPS)));
    renderAt(<CodesTab />);
    await userEvent.click(await screen.findByText("SCOPE"));
    expect(await screen.findByText("Project · Revision")).toBeInTheDocument();
    expect(screen.getByText(/시스템 코드 · 읽기 전용/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "저장" })).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("edits a group and saves the whole list", async () => {
    let body: unknown;
    server.use(
      http.get(`${API}/admin/codes`, () => HttpResponse.json(GROUPS)),
      http.put(`${API}/admin/codes/ADMIN_TEAM`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(GROUPS[0]);
      }),
    );
    renderAt(<CodesTab />);
    await userEvent.click(await screen.findByText("ADMIN_TEAM"));
    await userEvent.click(await screen.findByRole("button", { name: "코드 추가" }));
    const codes = screen.getAllByLabelText("코드");
    const names = screen.getAllByLabelText("이름");
    await userEvent.type(codes[1], "NEW_TEAM");
    await userEvent.type(names[1], "새 팀");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(body).toEqual({
        codes: [
          { code: "DESIGN_SYS", name: "설계시스템팀", sortOrder: 1, use: true },
          { code: "NEW_TEAM", name: "새 팀", sortOrder: 2, use: true },
        ],
      }),
    );
  });

  it("removes a code from an editable group", async () => {
    let body: unknown;
    server.use(
      http.get(`${API}/admin/codes`, () => HttpResponse.json(GROUPS)),
      http.put(`${API}/admin/codes/ADMIN_TEAM`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...GROUPS[0], codes: [] });
      }),
    );
    renderAt(<CodesTab />);
    await userEvent.click(await screen.findByText("ADMIN_TEAM"));
    await userEvent.click(await screen.findByRole("button", { name: "DESIGN_SYS 빼기" }));
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(body).toEqual({ codes: [] }));
  });
});
