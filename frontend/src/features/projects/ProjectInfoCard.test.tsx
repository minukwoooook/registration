import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import type { ProjectCard } from "../../api/types";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { CARD, LOOKUPS } from "../../test/projectFixtures";
import { ProjectInfoCard } from "./ProjectInfoCard";

function show(
  card: ProjectCard = CARD,
  onChanged = vi.fn(),
  onDeleted = vi.fn(),
  canManageTeams = true,
) {
  renderAt(
    <ProjectInfoCard
      card={card}
      lookups={LOOKUPS}
      canManageTeams={canManageTeams}
      onChanged={onChanged}
      onDeleted={onDeleted}
    />,
  );
  return { onChanged, onDeleted };
}

const capture = (method: "patch" | "post" | "put", path: string) => {
  const seen: { body?: unknown } = {};
  server.use(
    http[method](`${API}${path}`, async ({ request }) => {
      seen.body = await request.json();
      return HttpResponse.json({ id: 1 });
    }),
  );
  return seen;
};

describe("ProjectInfoCard", () => {
  it("suggests closing once the latest MTO has passed (switching stays manual)", () => {
    show({ ...CARD, closeSuggested: true });
    expect(screen.getByText("종료 제안")).toHaveAttribute("title", "가장 늦은 MTO가 지났습니다");
  });

  it("shows no close suggestion otherwise", () => {
    show();
    expect(screen.queryByText("종료 제안")).not.toBeInTheDocument();
  });

  it("shows the project with its display name, common name and attributes", () => {
    show();
    expect(screen.getByText("A칩")).toBeInTheDocument();
    expect(screen.getByText("공통명 A-Chip")).toBeInTheDocument();
    expect(screen.getByText("SoC")).toBeInTheDocument();
    expect(screen.getByText("System LSI")).toBeInTheDocument();
    expect(screen.getByText("진행 중")).toBeInTheDocument();
    expect(screen.getByText("PLM-0012")).toBeInTheDocument();
    expect(screen.getByText("PPC-0012").parentElement).toHaveTextContent("PLM Project Code");
    expect(screen.getByText(/관련 팀: SoC개발팀/)).toBeInTheDocument();
    expect(screen.getByText(/팀별 과제명: 검증팀 → A칩/)).toBeInTheDocument();
    expect(screen.queryByText(/전사 값과 다름/)).not.toBeInTheDocument();
  });

  it("shows teams and aliases without 관리 to a PM (ADMIN maps them)", () => {
    show(CARD, vi.fn(), vi.fn(), false);
    expect(screen.getByText(/관련 팀: SoC개발팀/)).toBeInTheDocument();
    expect(screen.getByText(/팀별 과제명: 검증팀 → A칩/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "관리" })).not.toBeInTheDocument();
  });

  it("opens the teams dialog from either 관리 link", async () => {
    show();
    await userEvent.click(screen.getAllByRole("button", { name: "관리" })[1]);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("resyncs only the fields ticked in the comparison", async () => {
    const seen = capture("post", "/projects/1/resync");
    const { onChanged } = show({
      ...CARD,
      erpDiff: [
        { field: "plmName", ours: "A-Chip Platform", erp: "v2" },
        { field: "plmProjectCode", ours: "PPC-0012", erp: "PPC-0013" },
      ],
    });
    expect(screen.getByText("전사 값과 다름 2")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "비교·재동기화" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("v2")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("checkbox", { name: "PLM 이름" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "재동기화" }));
    await waitFor(() => expect(seen.body).toEqual({ fields: ["plmName"] }));
    expect(onChanged).toHaveBeenCalled();
  });

  it("does not offer to resync an empty ERP name (the name is required)", async () => {
    show({
      ...CARD,
      erpDiff: [
        { field: "projectName", ours: "A-Chip", erp: null },
        { field: "plmProjectCode", ours: "PPC-0012", erp: "PPC-0013" },
      ],
    });
    await userEvent.click(screen.getByRole("button", { name: "비교·재동기화" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("checkbox", { name: "Project 이름" })).toBeDisabled();
    expect(within(dialog).getByRole("checkbox", { name: "PLM Project Code" })).toBeEnabled();
    expect(within(dialog).getByText("(없음)")).toBeInTheDocument();
  });

  it("says when no ERP row has our PLM code, instead of comparing", () => {
    show({ ...CARD, source: "ERP", erpRowMissing: true });
    expect(
      screen.getByText(
        "전사에서 PLM 코드를 찾을 수 없음 · 편집에서 전사 PLM 코드를 넣으면 비교합니다",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "비교·재동기화" })).not.toBeInTheDocument();
  });

  it("marks Project 이름 as required in the edit dialog", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: "편집" }));
    const dialog = await screen.findByRole("dialog");
    const required = [...dialog.querySelectorAll("label.ant-form-item-required")];
    expect(required.map((l) => l.textContent)).toEqual(["Project 이름"]);
  });

  it("edits values and extension attributes", async () => {
    const seen = capture("patch", "/projects/1");
    show();
    await userEvent.click(screen.getByRole("button", { name: "편집" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.clear(within(dialog).getByLabelText("Project 이름"));
    await userEvent.type(within(dialog).getByLabelText("Project 이름"), "A-Chip 2");
    await userEvent.clear(within(dialog).getByLabelText("PLM Project Code"));
    await userEvent.type(within(dialog).getByLabelText("PLM Project Code"), "PPC-0099");
    await userEvent.clear(within(dialog).getByLabelText("담당 사업부"));
    await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(seen.body).toEqual({
        name: "A-Chip 2",
        productType: "SOC",
        plmCode: "PLM-0012",
        plmName: "A-Chip Platform",
        plmProjectCode: "PPC-0099",
        attrs: { owner_div: null },
      }),
    );
  });

  it("links to the project already using a new code", async () => {
    server.use(
      http.patch(`${API}/projects/1/code`, () =>
        HttpResponse.json(
          {
            code: "RULE_VIOLATION",
            message: "이미 다른 Project가 쓰는 코드입니다",
            fields: [{ field: "code", reason: "IN_USE", detail: "7" }],
          },
          { status: 409 },
        ),
      ),
    );
    show();
    await userEvent.click(screen.getByRole("button", { name: "Project 메뉴" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "코드 변경" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.clear(within(dialog).getByLabelText("새 Project Code"));
    await userEvent.type(within(dialog).getByLabelText("새 Project Code"), "PRJ7");
    await userEvent.click(within(dialog).getByRole("button", { name: "변경" }));
    expect(await within(dialog).findByRole("link", { name: "그 Project 열기" })).toHaveAttribute(
      "href",
      "/projects/7",
    );
  });

  it("closes the project", async () => {
    const seen = capture("patch", "/projects/1");
    show();
    await userEvent.click(screen.getByRole("button", { name: "Project 메뉴" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "종료로 전환" }));
    await waitFor(() => expect(seen.body).toEqual({ status: "CLOSED" }));
  });

  it("deletes after confirmation", async () => {
    server.use(http.delete(`${API}/projects/1`, () => new HttpResponse(null, { status: 204 })));
    const { onDeleted } = show();
    await userEvent.click(screen.getByRole("button", { name: "Project 메뉴" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Project 삭제" }));
    await userEvent.click(await screen.findByRole("button", { name: "삭제" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
  });
});
