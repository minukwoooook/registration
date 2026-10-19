import { fireEvent, screen, waitFor, within } from "@testing-library/react";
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
  it("suggests closing once the PRA Date has passed (switching stays manual)", () => {
    show({ ...CARD, closeSuggested: true });
    expect(screen.getByText("종료 제안")).toHaveAttribute("title", "PRA Date가 지났습니다");
  });

  it("shows the PRA Date", () => {
    show();
    expect(screen.getByText("2026-12-15").parentElement).toHaveTextContent("PRA Date");
  });

  it("says PRA 미정 when the project has no PRA Date", () => {
    show({ ...CARD, praDate: null });
    expect(screen.getByText("PRA 미정")).toBeInTheDocument();
  });

  it("shows no close suggestion otherwise", () => {
    show();
    expect(screen.queryByText("종료 제안")).not.toBeInTheDocument();
  });

  it("shows the project with its PLM name, NickName and attributes", () => {
    show();
    expect(screen.getByRole("heading", { name: "A-Chip Platform" })).toBeInTheDocument();
    expect(screen.getByText("A-Chip")).toBeInTheDocument();
    expect(screen.queryByText(/공통명/)).not.toBeInTheDocument();
    expect(screen.getByText("SoC")).toBeInTheDocument();
    expect(screen.getByText("System LSI")).toBeInTheDocument();
    expect(screen.getByText("진행 중")).toBeInTheDocument();
    expect(screen.getByText("PLM-0012").parentElement).toHaveTextContent(
      "PLM Functional Project Code",
    );
    expect(screen.getByText("PPC-0012").parentElement).toHaveTextContent("PLM Project Code");
    expect(screen.getByText(/관련 팀: SoC개발팀/)).toBeInTheDocument();
    expect(screen.getByText(/팀별 과제명: 검증팀 → A칩/)).toBeInTheDocument();
    expect(screen.queryByText(/전사 값과 다름/)).not.toBeInTheDocument();
  });

  it("falls back to the display name when there is no PLM name", () => {
    show({ ...CARD, plmName: null });
    expect(screen.getByRole("heading", { name: "A칩" })).toBeInTheDocument();
    expect(screen.queryByText("A-Chip")).not.toBeInTheDocument();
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
    await userEvent.click(within(dialog).getByRole("checkbox", { name: "PLM Project Name" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "재동기화" }));
    await waitFor(() => expect(seen.body).toEqual({ fields: ["plmName"] }));
    expect(onChanged).toHaveBeenCalled();
  });

  it("names a PRA Date difference in the comparison", async () => {
    show({ ...CARD, erpDiff: [{ field: "praDate", ours: "2026-12-15", erp: "2027-01-31" }] });
    await userEvent.click(screen.getByRole("button", { name: "비교·재동기화" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("checkbox", { name: "PRA Date" })).toBeInTheDocument();
  });

  it("says when no ERP row has our PLM code, instead of comparing", () => {
    show({ ...CARD, source: "ERP", erpRowMissing: true });
    expect(
      screen.getByText(
        "전사에서 PLM Functional Project Code를 찾을 수 없음 · 편집에서 고치면 비교합니다",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "비교·재동기화" })).not.toBeInTheDocument();
  });

  const EDIT_LABELS = [
    "Product Type",
    "PLM Project Name",
    "PLM Project Code",
    "Project NickName",
    "PLM Functional Project Code",
    "PRA Date",
  ];
  const LOCKED = EDIT_LABELS.filter((l) => l !== "Project NickName" && l !== "PRA Date");

  async function openEdit(card: ProjectCard = CARD) {
    show(card);
    await userEvent.click(screen.getByRole("button", { name: "편집" }));
    return screen.findByRole("dialog");
  }

  it("lists the edit fields in form order with Project NickName and PRA Date required", async () => {
    const dialog = await openEdit();
    const labels = [...dialog.querySelectorAll("label")].map((l) => l.textContent);
    expect(labels.slice(0, 6)).toEqual(EDIT_LABELS);
    const required = [...dialog.querySelectorAll("label.ant-form-item-required")];
    expect(required.map((l) => l.textContent)).toEqual(["Project NickName", "PRA Date"]);
  });

  it("locks the ERP values of a linked ERP project, but never the PRA Date", async () => {
    const dialog = await openEdit();
    for (const l of LOCKED) expect(within(dialog).getByLabelText(l)).toBeDisabled();
    expect(within(dialog).getByLabelText("Project NickName")).toBeEnabled();
    expect(within(dialog).getByLabelText("PRA Date")).toBeEnabled();
  });

  it("cannot save without a PRA Date and sends a changed one", async () => {
    const seen = capture("patch", "/projects/1");
    const dialog = await openEdit({ ...CARD, praDate: null });
    expect(within(dialog).getByRole("button", { name: "저장" })).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText("PRA Date"), {
      target: { value: "2027-02-28" },
    });
    await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    await waitFor(() => expect(seen.body).toMatchObject({ praDate: "2027-02-28" }));
  });

  it("unlocks a value the ERP row lacks", async () => {
    const dialog = await openEdit({
      ...CARD,
      erpDiff: [{ field: "plmProjectCode", ours: "PPC-0012", erp: null }],
    });
    expect(within(dialog).getByLabelText("PLM Project Code")).toBeEnabled();
    expect(within(dialog).getByLabelText("PLM Project Name")).toBeDisabled();
  });

  it.each([
    ["an ERP project whose row is missing", { ...CARD, erpRowMissing: true }],
    ["a LOCAL project", { ...CARD, source: "LOCAL" as const }],
  ])("unlocks everything for %s", async (_, card) => {
    const dialog = await openEdit(card);
    for (const l of EDIT_LABELS) expect(within(dialog).getByLabelText(l)).toBeEnabled();
  });

  it("edits values and extension attributes", async () => {
    const seen = capture("patch", "/projects/1");
    const dialog = await openEdit({ ...CARD, source: "LOCAL" });
    await userEvent.clear(within(dialog).getByLabelText("Project NickName"));
    await userEvent.type(within(dialog).getByLabelText("Project NickName"), "A-Chip 2");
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
        praDate: "2026-12-15",
        attrs: { owner_div: null },
      }),
    );
  });

  it("does not say a code change links to the ERP", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: "Project 메뉴" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "코드 변경" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("변경 이력이 남습니다.")).toBeInTheDocument();
    expect(within(dialog).queryByText(/전사/)).not.toBeInTheDocument();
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
