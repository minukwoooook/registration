import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SystemInfo } from "../../api/types";
import { server } from "../../mocks/server";
import { LOOKUPS } from "../../test/projectFixtures";
import { API, renderAt } from "../../test/render";
import { BasicTab } from "./BasicTab";

const SYS: SystemInfo = {
  id: 1,
  systemCode: "BUSCFG",
  systemName: "Bus Config",
  systemGroup: "Infra",
  description: "버스 설정",
  scope: "PR",
  use: true,
  owners: [{ userId: "adm01", name: "박서연" }],
  latestVersionId: null,
  latestVersionNo: null,
  draftVersionId: 3,
  healthCheck: false,
  registrations: { ongoing: 0, total: 0 },
  updatedBy: "adm01",
  updatedAt: "2026-09-29T00:00:00",
};

describe("BasicTab (S8 기본 정보)", () => {
  beforeEach(() => {
    server.use(
      http.get(`${API}/lookups`, () =>
        HttpResponse.json({ ...LOOKUPS, systemGroups: ["Infra", "Tools"] }),
      ),
    );
  });

  it("shows the system with a read-only code", () => {
    renderAt(<BasicTab system={SYS} onSaved={vi.fn()} onDeleted={vi.fn()} />);
    expect(screen.getByLabelText("System Code")).toBeDisabled();
    expect(screen.getByLabelText("이름")).toHaveValue("Bus Config");
    expect(screen.getByLabelText("System Group")).toHaveValue("Infra");
    expect(screen.getByText("박서연")).toBeInTheDocument();
  });

  it("changes the group to one in use", async () => {
    let patch: Record<string, unknown> = {};
    server.use(
      http.patch(`${API}/admin/systems/1`, async ({ request }) => {
        patch = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(SYS);
      }),
    );
    const onSaved = vi.fn();
    renderAt(<BasicTab system={SYS} onSaved={onSaved} onDeleted={vi.fn()} />);
    const group = screen.getByLabelText("System Group");
    await userEvent.clear(group);
    await userEvent.type(group, "too");
    await userEvent.click(await screen.findByTitle("Tools"));
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(patch.systemGroup).toBe("Tools");
  });

  it("cannot empty a group once set", async () => {
    renderAt(<BasicTab system={SYS} onSaved={vi.fn()} onDeleted={vi.fn()} />);
    await userEvent.clear(screen.getByLabelText("System Group"));
    expect(screen.getByText("System Group은 비울 수 없습니다")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "저장" })).toBeDisabled();
  });

  it("saves other info of an unclassified System without a group", async () => {
    let patch: Record<string, unknown> = {};
    server.use(
      http.patch(`${API}/admin/systems/1`, async ({ request }) => {
        patch = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(SYS);
      }),
    );
    const onSaved = vi.fn();
    const loose = { ...SYS, systemGroup: null };
    renderAt(<BasicTab system={loose} onSaved={onSaved} onDeleted={vi.fn()} />);
    expect(screen.getByLabelText("System Group")).toHaveValue("");
    await userEvent.type(screen.getByLabelText("이름"), "2");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(patch.systemGroup).toBeNull();
  });

  it("saves basic info and owners", async () => {
    let patch: unknown;
    let owners: unknown;
    server.use(
      http.patch(`${API}/admin/systems/1`, async ({ request }) => {
        patch = await request.json();
        return HttpResponse.json(SYS);
      }),
      http.put(`${API}/admin/systems/1/owners`, async ({ request }) => {
        owners = await request.json();
        return HttpResponse.json(SYS);
      }),
      http.get(`${API}/users`, ({ request }) =>
        HttpResponse.json(
          new URL(request.url).searchParams.get("q") === "kim"
            ? [{ userId: "kim01", name: "김철수", teamCode: "T", teamName: "팀" }]
            : [],
        ),
      ),
    );
    const onSaved = vi.fn();
    renderAt(<BasicTab system={SYS} onSaved={onSaved} onDeleted={vi.fn()} />);
    await userEvent.clear(screen.getByLabelText("이름"));
    await userEvent.type(screen.getByLabelText("이름"), "Bus");
    await userEvent.click(screen.getByRole("switch", { name: "사용" }));
    await userEvent.type(screen.getByLabelText("담당자"), "kim");
    await userEvent.click(await screen.findByTitle("김철수 (kim01) · 팀"));
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(patch).toEqual({
      systemName: "Bus",
      systemGroup: "Infra",
      description: "버스 설정",
      scope: "PR",
      use: false,
    });
    expect(owners).toEqual({ userIds: ["adm01", "kim01"] });
  });

  it("shows why a scope change was refused", async () => {
    server.use(
      http.patch(`${API}/admin/systems/1`, () =>
        HttpResponse.json(
          {
            code: "RULE_VIOLATION",
            message: "바꾼 Scope에서 규칙을 어기는 정의가 있습니다",
            fields: [
              { sectionKey: "blk", inputKey: null, reason: "SUBCAT_NOT_ALLOWED", detail: "BLOCK" },
            ],
          },
          { status: 409 },
        ),
      ),
    );
    renderAt(<BasicTab system={SYS} onSaved={vi.fn()} onDeleted={vi.fn()} />);
    await userEvent.click(screen.getByLabelText("Project (P)"));
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(
      await screen.findByText("blk: P System에서 쓸 수 없는 Sub Category (BLOCK)"),
    ).toBeInTheDocument();
  });

  it("deletes after confirmation", async () => {
    let deleted = false;
    server.use(
      http.delete(`${API}/admin/systems/1`, () => {
        deleted = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const onDeleted = vi.fn();
    renderAt(<BasicTab system={SYS} onSaved={vi.fn()} onDeleted={onDeleted} />);
    await userEvent.click(screen.getByRole("button", { name: "System 삭제" }));
    await userEvent.click(await screen.findByRole("button", { name: "삭제" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(deleted).toBe(true);
  });
});
