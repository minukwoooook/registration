import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Form } from "../../api/types";
import { setEmbedEntry } from "../../app/session";
import { server } from "../../mocks/server";
import { LOOKUPS, PRED } from "../../test/projectFixtures";
import { API, newQueryClient } from "../../test/render";
import { RegistrationPage } from "./RegistrationPage";

const FORM: Form = {
  versionId: 12,
  registration: {
    id: 1,
    system: { id: 3, code: "BUSCFG", name: "Bus Config", scope: "PR" },
    project: { id: 7, code: "PRJ7", displayName: "칠번" },
    revision: { id: 5, name: "EVT1" },
    versionId: 10,
    versionNo: 2,
    status: "INCOMPLETE",
    missingCount: 1,
    origin: "MANUAL",
    supportStart: null,
    supportEnd: null,
    supportEndDefault: "2026-12-31",
  },
  predecessors: [],
  linkIssues: [],
  sections: [
    {
      sectionKey: "common",
      name: "공통",
      subcatType: null,
      minItems: 0,
      inputs: [
        {
          inputKey: "jira_key",
          type: "TEXT",
          label: "Jira",
          required: true,
          attrs: [],
          options: [],
          dependsOn: [],
        },
      ],
    },
  ],
  items: [],
  values: [],
  missing: [
    { sectionKey: "common", inputKey: "jira_key", item: null, cause: "DIRECT", detail: null },
  ],
};

function show(
  form: Form = FORM,
  path: string | { pathname: string; state: unknown } = "/registrations/1",
) {
  server.use(
    http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
    http.get(`${API}/registrations/1/form`, () => HttpResponse.json(form)),
  );
  const router = createMemoryRouter(
    [
      { path: "/registrations/:regId", element: <RegistrationPage /> },
      { path: "/projects/:pid", element: <p>허브</p> },
      { path: "/projects/:pid/systems/new", element: <p>System 추가</p> },
      { path: "/systems/:sid", element: <p>System 기준</p> },
      { path: "/embed/registration", element: <p>팝업 진입</p> },
    ],
    {
      initialEntries: [path],
    },
  );
  render(
    <QueryClientProvider client={newQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const SAVED = { status: "IN_PROGRESS", missingCount: 0, linkedUpdated: 0, warnings: [] };

describe("RegistrationPage → S12", () => {
  it("compares with other Registrations, this one as the base", async () => {
    const router = show();
    await userEvent.click(await screen.findByRole("button", { name: "다른 Project와 비교" }));
    expect(await screen.findByText("System 기준")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/systems/3");
    expect(router.state.location.search).toBe("?tab=compare&regs=1");
  });
});

const patchSaved = (result: { status: string; missingCount: number }) =>
  server.use(
    http.patch(`${API}/registrations/1/values`, () =>
      HttpResponse.json({ ...SAVED, ...result, invalidated: [] }),
    ),
  );

describe("RegistrationPage (S5) · 저장 결과", () => {
  it("tells a complete save in place, without moving the PM anywhere", async () => {
    const router = show();
    patchSaved({ status: "IN_PROGRESS", missingCount: 0 });
    await userEvent.type(await screen.findByLabelText(/Jira/), "DV-A");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(await screen.findByText("✓ 저장했습니다 · 등록 완료 상태입니다")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/registrations/1");
    expect(screen.getByRole("button", { name: "저장됨 ✓" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "첫 빈 칸으로 이동" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Project로 돌아가기" }));
    expect(await screen.findByText("허브")).toBeInTheDocument();
  });

  it("tells how many required cells are left and jumps to the first empty one", async () => {
    Element.prototype.scrollIntoView = () => {};
    show();
    patchSaved({ status: "INCOMPLETE", missingCount: 2 });
    await userEvent.type(await screen.findByLabelText(/Jira/), "x");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(
      await screen.findByText("저장했습니다 · 필수 항목 2개가 남았습니다"),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "첫 빈 칸으로 이동" }));
    await waitFor(() =>
      expect(screen.getByLabelText(/Jira/).closest("[data-input]")).toHaveAttribute(
        "data-focused",
        "true",
      ),
    );
  });

  it("only says 저장했습니다 for a status that is neither 입력 필요 nor 등록 완료", async () => {
    show();
    patchSaved({ status: "DEACTIVATED", missingCount: 1 });
    await userEvent.type(await screen.findByLabelText(/Jira/), "x");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(await screen.findByText("저장했습니다")).toBeInTheDocument();
    expect(screen.queryByText(/필수 항목/)).not.toBeInTheDocument();
  });

  it("drops the banner as soon as the form is edited again", async () => {
    show();
    patchSaved({ status: "IN_PROGRESS", missingCount: 0 });
    await userEvent.type(await screen.findByLabelText(/Jira/), "DV-A");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await screen.findByText("✓ 저장했습니다 · 등록 완료 상태입니다");
    await userEvent.type(screen.getByLabelText(/Jira/), "1");
    expect(screen.queryByText("✓ 저장했습니다 · 등록 완료 상태입니다")).not.toBeInTheDocument();
  });

  it("shows the banner once on arrival from the last System 추가 step", async () => {
    show(FORM, {
      pathname: "/registrations/1",
      state: { saved: { status: "INCOMPLETE", missingCount: 1 } },
    });
    expect(
      await screen.findByText("저장했습니다 · 필수 항목 1개가 남았습니다"),
    ).toBeInTheDocument();
  });

  it("shows no banner on a plain visit", async () => {
    show();
    await screen.findByLabelText(/Jira/);
    expect(screen.queryByText(/저장했습니다/)).not.toBeInTheDocument();
  });
});

describe("RegistrationPage (S5) · 자동 등록 안내", () => {
  const DEFAULT_SYS: Form = {
    ...FORM,
    registration: { ...FORM.registration!, origin: "DEFAULT_SYS" },
  };
  const NOTE = "이 System은 기본 System으로 자동 추가되었습니다";

  it("tells that a Default System registered it when System 추가 sends the PM here", async () => {
    show(DEFAULT_SYS, { pathname: "/registrations/1", state: { autoRegistered: true } });
    expect(await screen.findByText(NOTE)).toBeInTheDocument();
  });

  it("says nothing for a Registration the PM made, or on a plain visit", async () => {
    show(FORM, { pathname: "/registrations/1", state: { autoRegistered: true } });
    await screen.findByLabelText(/Jira/);
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
  });

  it("says nothing on a plain visit to an auto-registered one", async () => {
    show(DEFAULT_SYS);
    await screen.findByLabelText(/Jira/);
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
  });
});

describe("RegistrationPage (S5) · 비활성", () => {
  const OFF: Form = {
    ...FORM,
    registration: {
      ...FORM.registration!,
      status: "DEACTIVATED",
      deactivatedBy: "김하늘",
      deactivatedAt: "2026-10-10T01:00:00",
    },
  };

  it("shows who deactivated it and locks the form until 비활성 해제", async () => {
    show(OFF);
    server.use(
      http.post(`${API}/registrations/1/reactivate`, () => {
        server.use(http.get(`${API}/registrations/1/form`, () => HttpResponse.json(FORM)));
        return HttpResponse.json({ status: "INCOMPLETE", missingCount: 1 });
      }),
    );
    expect(await screen.findByText("비활성 상태입니다")).toBeInTheDocument();
    expect(screen.getByText("김하늘님이 2026-10-10에 비활성화했습니다")).toBeInTheDocument();
    expect(screen.getByLabelText(/Jira/)).toBeDisabled();
    expect(screen.getByRole("button", { name: "저장됨 ✓" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "다른 Project에서 불러오기" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "비활성 해제" }));
    await waitFor(() => expect(screen.getByLabelText(/Jira/)).toBeEnabled());
    expect(screen.queryByText("비활성 상태입니다")).not.toBeInTheDocument();
  });

  it("keeps an active Registration editable", async () => {
    show();
    expect(await screen.findByLabelText(/Jira/)).toBeEnabled();
    expect(screen.queryByText("비활성 상태입니다")).not.toBeInTheDocument();
  });
});

const PERM_FORM: Form = {
  ...FORM,
  sections: [
    {
      ...FORM.sections[0],
      inputs: [
        ...FORM.sections[0].inputs,
        {
          inputKey: "perm_ok",
          type: "CHECKBOX",
          label: "권한 확인",
          required: false,
          attrs: [
            { key: "action_type", values: ["SQL"] },
            { key: "action_query_id", values: ["9"] },
          ],
          options: [],
          dependsOn: ["jira_key"],
        },
      ],
    },
  ],
  values: [{ inputKey: "jira_key", item: null, values: ["DV-A"], source: "USER" }],
};

describe("RegistrationPage (S5) · P5", () => {
  it("runs a Checkbox Action against this Registration's System, version and Revision", async () => {
    let body: unknown;
    show(PERM_FORM);
    server.use(
      http.post(`${API}/runtime/action`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ status: "OK", message: "" });
      }),
    );
    await userEvent.click(await screen.findByRole("checkbox", { name: /권한 확인/ }));
    await waitFor(() =>
      expect(body).toEqual({
        systemId: 3,
        versionId: 10,
        projectId: 7,
        revisionId: 5,
        inputKey: "perm_ok",
        item: null,
        formValues: { common: { jira_key: "DV-A" }, item: {} },
      }),
    );
  });

  it("tells which checks the server cleared on save", async () => {
    show(PERM_FORM);
    server.use(
      http.post(`${API}/runtime/action`, () => HttpResponse.json({ status: "OK", message: "" })),
      http.patch(`${API}/registrations/1/values`, () =>
        HttpResponse.json({
          ...SAVED,
          invalidated: [
            { inputKey: "perm_ok", item: null, reason: "ACTION_FAIL", message: "권한 없음" },
          ],
        }),
      ),
    );
    await userEvent.click(await screen.findByRole("checkbox", { name: /권한 확인/ }));
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(
      await screen.findByText(
        "저장했지만 확인에 실패해 체크를 해제했습니다: 권한 확인 (권한 없음)",
      ),
    ).toBeInTheDocument();
  });

  it("deactivates after confirming, and offers to reactivate a deactivated one", async () => {
    let called = "";
    show();
    server.use(
      http.post(`${API}/registrations/1/deactivate`, () => {
        called = "deactivate";
        return HttpResponse.json({ status: "DEACTIVATED", missingCount: 1 });
      }),
    );
    await userEvent.click(await screen.findByRole("button", { name: "더보기" }));
    await userEvent.click(await screen.findByText("비활성화"));
    expect(
      await screen.findByText(
        "비활성화하면 이 Project의 지원 대상에서 빠집니다. 언제든 해제할 수 있습니다.",
      ),
    ).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "비활성화" }));
    await waitFor(() => expect(called).toBe("deactivate"));
  });

  it("offers 비활성 해제 when deactivated", async () => {
    show({ ...FORM, registration: { ...FORM.registration!, status: "DEACTIVATED" } });
    await userEvent.click(await screen.findByRole("button", { name: "더보기" }));
    expect(await screen.findByRole("menuitem", { name: "비활성 해제" })).toBeInTheDocument();
  });

  it("deletes after confirming and goes back to the hub", async () => {
    let deleted = false;
    const router = show();
    server.use(
      http.delete(`${API}/registrations/1`, ({ request }) => {
        if (new URL(request.url).searchParams.get("dryRun"))
          return HttpResponse.json({ deletable: true, successors: [] });
        deleted = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await userEvent.click(await screen.findByRole("button", { name: "더보기" }));
    await userEvent.click(await screen.findByText("삭제"));
    expect(
      (await screen.findAllByText("이 Project의 EVT1에서 Bus Config를 삭제할까요?"))[0],
    ).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "삭제" }));
    expect(await screen.findByText("허브")).toBeInTheDocument();
    expect(deleted).toBe(true);
    expect(router.state.location.pathname).toBe("/projects/7");
  });

  it("lists the successors that lose their Link before deleting", async () => {
    show();
    server.use(
      http.delete(`${API}/registrations/1`, () =>
        HttpResponse.json({
          deletable: true,
          successors: [
            {
              registrationId: 31,
              systemName: "Perf",
              projectDisplayName: "칠번",
              revisionName: "EVT1",
            },
          ],
        }),
      ),
    );
    await userEvent.click(await screen.findByRole("button", { name: "더보기" }));
    await userEvent.click(await screen.findByText("삭제"));
    expect(
      await screen.findByText(
        "Bus Config의 값을 Link로 받는 후행 1건은 연결이 끊깁니다: Perf (칠번 / EVT1)",
      ),
    ).toBeInTheDocument();
  });

  it("shows the predecessors with their status in the header", async () => {
    show({
      ...FORM,
      predecessors: [
        { ...PRED, systemId: 9, name: "TraceX", registrationId: 20, status: "IN_PROGRESS" },
      ],
    });
    expect(await screen.findByRole("link", { name: /TraceX/ })).toHaveAttribute(
      "href",
      "/registrations/20",
    );
  });

  describe("a PR predecessor of this P System (spec.md → PR 선행 → P 후행)", () => {
    const portal = (status: string, pom: Partial<Form["predecessors"][number]> = {}): Form => ({
      ...FORM,
      registration: {
        ...FORM.registration!,
        system: { id: 14, code: "PORTAL", name: "Portal", scope: "P" },
        revision: null,
        status,
      },
      predecessors: [
        {
          ...PRED,
          systemId: 13,
          name: "POM",
          scope: "PR",
          registrationId: null,
          status: null,
          revisions: [
            { revisionId: 5, revisionName: "EVT1", registrationId: 40, status: "IN_PROGRESS" },
            { revisionId: 6, revisionName: "EVT2", registrationId: null, status: null },
          ],
          ...pom,
        },
      ],
    });

    it("says under the header which Revision lacks it, with a way to register it", async () => {
      const router = show(portal("IN_PROGRESS"));
      const line = await screen.findByText(
        "EVT2에 POM이 추가되지 않았습니다(Portal의 선행 시스템)",
      );
      expect(line).toHaveAttribute(
        "title",
        "이 Revision에 POM이 필요 없으면 추가한 뒤 비활성화하세요",
      );
      expect(screen.queryByText(/EVT1에 POM이/)).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole("link", { name: "추가하러 가기 →" }));
      expect(router.state.location.pathname + router.state.location.search).toBe(
        "/projects/7/systems/new?revision=6&system=13",
      );
    });

    it("fits the particle to the predecessor's name", async () => {
      show(portal("IN_PROGRESS", { name: "Jira" }));
      const line = await screen.findByText(
        "EVT2에 Jira가 추가되지 않았습니다(Portal의 선행 시스템)",
      );
      expect(line).toHaveAttribute(
        "title",
        "이 Revision에 Jira가 필요 없으면 추가한 뒤 비활성화하세요",
      );
    });

    it.each(["DONE", "DEACTIVATED"])("says nothing once this registration is %s", async (s) => {
      show(portal(s));
      await screen.findByText("Portal");
      expect(screen.queryByText(/에 POM이 추가되지 않았습니다/)).not.toBeInTheDocument();
    });

    it("says nothing when the predecessor cannot be registered", async () => {
      show(portal("IN_PROGRESS", { available: false, unavailableReason: "NOT_IN_USE" }));
      await screen.findByText("추가할 수 없음(사용 중지)");
      expect(screen.queryByText(/에 POM이 추가되지 않았습니다/)).not.toBeInTheDocument();
    });
  });

  describe("blocked Links (spec.md → 막힌 Link 안내)", () => {
    const reuse = {
      mode: "LINK" as const,
      systemCode: "TRX",
      systemName: "TraceX",
      inputKey: "out",
    };
    const blocked = (predecessorRegistrationId: number | null): Form => ({
      ...FORM,
      predecessors: [
        {
          ...PRED,
          systemId: 9,
          name: "TraceX",
          registrationId: predecessorRegistrationId,
          status: predecessorRegistrationId ? "IN_PROGRESS" : null,
        },
      ],
      sections: [
        {
          ...FORM.sections[0],
          inputs: [{ ...FORM.sections[0].inputs[0], inputKey: "path", label: "경로", reuse }],
        },
      ],
      linkIssues: [
        {
          inputKey: "path",
          item: null,
          detail: "PRED_EMPTY",
          predecessorSystemId: 9,
          predecessorRegistrationId,
        },
      ],
    });

    it("marks the predecessor 값 필요 and opens its field, highlighted", async () => {
      Element.prototype.scrollIntoView = () => {};
      server.use(
        http.get(`${API}/registrations/20/form`, () =>
          HttpResponse.json({
            ...FORM,
            registration: { ...FORM.registration!, id: 20 },
            sections: [
              {
                ...FORM.sections[0],
                inputs: [{ ...FORM.sections[0].inputs[0], inputKey: "out", label: "출력" }],
              },
            ],
          }),
        ),
      );
      const router = show(blocked(20));
      expect(await screen.findByText("값 필요 1")).toBeInTheDocument();
      await userEvent.click(screen.getByRole("link", { name: "TraceX에서 입력 →" }));
      expect(router.state.location.search).toBe("?focus=out");
      const field = (await screen.findByLabelText(/출력/)).closest("[data-input]")!;
      expect(field).toHaveAttribute("data-focused", "true");
    });

    it("opens S4 for an unregistered predecessor, in this Revision", async () => {
      const router = show(blocked(null));
      await userEvent.click(await screen.findByRole("link", { name: "TraceX 추가 →" }));
      expect(router.state.location.pathname + router.state.location.search).toBe(
        "/projects/7/systems/new?revision=5&system=9",
      );
    });

    it("highlights the focused field only until the next save", async () => {
      Element.prototype.scrollIntoView = () => {};
      server.use(
        http.patch(`${API}/registrations/1/values`, () =>
          HttpResponse.json({ ...SAVED, invalidated: [] }),
        ),
      );
      show(FORM, "/registrations/1?focus=jira_key");
      const field = (await screen.findByLabelText(/Jira/)).closest("[data-input]")!;
      expect(field).toHaveAttribute("data-focused", "true");
      await userEvent.type(screen.getByLabelText(/Jira/), "J-1");
      await userEvent.click(screen.getByRole("button", { name: "저장" }));
      await waitFor(() =>
        expect(screen.getByLabelText(/Jira/).closest("[data-input]")).not.toHaveAttribute(
          "data-focused",
        ),
      );
    });
  });

  it("says why a PM cannot delete", async () => {
    show();
    server.use(
      http.delete(`${API}/registrations/1`, () =>
        HttpResponse.json({ deletable: false, successors: [] }),
      ),
    );
    await userEvent.click(await screen.findByRole("button", { name: "더보기" }));
    await userEvent.click(await screen.findByText("삭제"));
    expect(
      await screen.findByText(
        "직접 입력하거나 불러온 값이 있는 System은 ADMIN만 지울 수 있습니다.",
      ),
    ).toBeInTheDocument();
  });

  it("switches to the history and back", async () => {
    show();
    server.use(
      http.get(`${API}/registrations/1/history`, () =>
        HttpResponse.json({ entries: [], nextCursor: null }),
      ),
    );
    await userEvent.click(await screen.findByRole("button", { name: "변경 이력" }));
    expect(await screen.findByText("이력이 없습니다")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "입력으로 돌아가기" }));
    expect(await screen.findByLabelText(/Jira/)).toBeInTheDocument();
  });

  it("fills the form from another registration and saves it as COPY", async () => {
    let body: unknown;
    show();
    server.use(
      http.get(`${API}/registrations/1/copy-sources`, () =>
        HttpResponse.json([
          {
            registrationId: 40,
            projectDisplayName: "A칩",
            projectCode: "PRJ1",
            revisionName: "EVT1",
            status: "IN_PROGRESS",
            versionNo: 2,
            updatedAt: "2026-09-30T10:00:00",
          },
        ]),
      ),
      http.post(`${API}/registrations/1/copy-preview`, () =>
        HttpResponse.json({
          changes: [{ inputKey: "jira_key", item: null, values: ["DV-C"], current: [] }],
          itemsAdded: [],
          unmatchedItems: [],
          skipped: [],
        }),
      ),
      http.patch(`${API}/registrations/1/values`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...SAVED, invalidated: [] });
      }),
    );
    await userEvent.click(await screen.findByRole("button", { name: "다른 Project에서 불러오기" }));
    await userEvent.click(await screen.findByRole("button", { name: "A칩 / EVT1 미리보기" }));
    await userEvent.click(await screen.findByRole("button", { name: "적용" }));
    expect(await screen.findByLabelText(/Jira/)).toHaveValue("DV-C");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(body).toEqual({
        changes: [{ inputKey: "jira_key", item: null, values: ["DV-C"], source: "COPY" }],
        itemsAdded: [],
        itemsRemoved: [],
      }),
    );
  });
});

describe("RegistrationPage (S5)", () => {
  it("shows the System, where it is registered, its status and version", async () => {
    show();
    expect(await screen.findByText("Bus Config")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "칠번 (PRJ7) / EVT1" })).toHaveAttribute(
      "href",
      "/projects/7",
    );
    expect(screen.getByText("입력 필요 1")).toBeInTheDocument();
    expect(screen.getByText("v2")).toBeInTheDocument();
    expect(screen.getByText("비우면 PRA Date 2026-12-31")).toBeInTheDocument();
  });

  it("goes back to its Project's hub, wherever it was opened from", async () => {
    const router = show();
    const hub = await screen.findByRole("link", { name: "칠번 Project 현황으로 이동" });
    expect(hub).toHaveTextContent("칠번 Project 현황으로"); // a destination, not a back arrow
    expect(hub).not.toHaveTextContent("←");
    await userEvent.click(hub);
    expect(router.state.location.pathname).toBe("/projects/7");
  });

  it("says PRA 미정 when there is no default end", async () => {
    show({ ...FORM, registration: { ...FORM.registration!, supportEndDefault: null } });
    expect(await screen.findByText("비우면 종료일 없음 (PRA 미정)")).toBeInTheDocument();
  });

  it("saves changed values and shows the new status", async () => {
    let body: unknown;
    show();
    server.use(
      http.patch(`${API}/registrations/1/values`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({
          status: "IN_PROGRESS",
          missingCount: 0,
          invalidated: [],
          linkedUpdated: 0,
          warnings: [],
        });
      }),
    );
    await userEvent.type(await screen.findByLabelText(/Jira/), "DV-A");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(body).toEqual({
        changes: [{ inputKey: "jira_key", item: null, values: ["DV-A"] }],
        itemsAdded: [],
        itemsRemoved: [],
      }),
    );
  });

  it("shows why a cell was refused", async () => {
    show();
    server.use(
      http.patch(`${API}/registrations/1/values`, () =>
        HttpResponse.json(
          {
            code: "VALIDATION_FAILED",
            message: "입력값을 확인하세요",
            fields: [{ inputKey: "jira_key", item: null, reason: "REGEX_MISMATCH" }],
          },
          { status: 400 },
        ),
      ),
    );
    await userEvent.type(await screen.findByLabelText(/Jira/), "x");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(await screen.findByText("형식이 맞지 않습니다")).toBeInTheDocument();
  });

  it("saves the support period", async () => {
    let body: unknown;
    show();
    server.use(
      http.patch(`${API}/registrations/1`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({
          status: "DONE",
          missingCount: 1,
          invalidated: [],
          linkedUpdated: 0,
          warnings: [],
        });
      }),
    );
    await userEvent.type(await screen.findByLabelText("지원 종료일"), "2026-10-01");
    await userEvent.click(screen.getByRole("button", { name: "기간 저장" }));
    await waitFor(() => expect(body).toEqual({ supportStart: null, supportEnd: "2026-10-01" }));
  });
});

describe("RegistrationPage (S5) · 헤더와 정렬 (P9zm)", () => {
  const column = () => document.querySelector(".reg-task") as HTMLElement;
  // A P System whose PR predecessor is missing in EVT2: a notice above the support period.
  const portal: Form = {
    ...FORM,
    registration: {
      ...FORM.registration!,
      system: { id: 14, code: "PORTAL", name: "Portal", scope: "P" },
      revision: null,
    },
    predecessors: [
      { ...PRED, systemId: 9, name: "TraceX", registrationId: 20, status: "IN_PROGRESS" },
      {
        ...PRED,
        systemId: 13,
        name: "POM",
        scope: "PR",
        registrationId: null,
        status: null,
        revisions: [{ revisionId: 6, revisionName: "EVT2", registrationId: null, status: null }],
      },
    ],
  };

  it("puts the name, the Project and the predecessors on three lines, the actions apart", async () => {
    show(portal);
    const header = await screen.findByTestId("reg-header");
    const lines = [...header.querySelectorAll(".reg-page-identity > *")] as HTMLElement[];
    expect(lines).toHaveLength(3);
    expect(within(lines[0]).getByText("Portal")).toBeInTheDocument();
    expect(within(lines[0]).getByText("입력 필요 1")).toBeInTheDocument();
    expect(within(lines[0]).getByText("v2")).toBeInTheDocument();
    expect(within(lines[1]).getByRole("link", { name: "칠번 (PRJ7)" })).toBeInTheDocument();
    expect(within(lines[2]).getByRole("link", { name: /TraceX/ })).toBeInTheDocument();
    const actions = header.querySelector(".reg-page-actions") as HTMLElement;
    for (const name of ["다른 Project에서 불러오기", "다른 Project와 비교", "변경 이력", "더보기"])
      expect(within(actions).getByRole("button", { name })).toBeInTheDocument();
  });

  it("has no predecessor line when there are no predecessors", async () => {
    show();
    const header = await screen.findByTestId("reg-header");
    expect(header.querySelectorAll(".reg-page-identity > *")).toHaveLength(2);
  });

  it("aligns the notices, the support period and the form in one column", async () => {
    show(portal);
    await screen.findByLabelText(/Jira/);
    expect(column()).toContainElement(screen.getByText(/EVT2에 POM이 추가되지 않았습니다/));
    expect(column()).toContainElement(screen.getByLabelText("지원 시작일"));
    expect(column()).toContainElement(document.querySelector(".reg-form-sheet") as HTMLElement);
    expect(column()).not.toContainElement(screen.getByTestId("reg-header"));
  });

  it("shows the history outside the column, at full width", async () => {
    show();
    server.use(
      http.get(`${API}/registrations/1/history`, () =>
        HttpResponse.json({ entries: [], nextCursor: null }),
      ),
    );
    await userEvent.click(await screen.findByRole("button", { name: "변경 이력" }));
    const history = await screen.findByText("이력이 없습니다");
    expect(column()).toContainElement(screen.getByLabelText("지원 시작일"));
    expect(column()).not.toContainElement(history);
  });
});

describe("RegistrationPage (S5) in a System page popup (S5-E)", () => {
  const ENTRY = "/embed/registration?projectCode=PRJ7&systemCode=BUSCFG&revisionName=EVT1";
  beforeEach(() => setEmbedEntry(ENTRY));
  afterEach(() => setEmbedEntry(null));

  it("has no way to the hub: no back link, the Project is plain text", async () => {
    show();
    expect(await screen.findByText("칠번 (PRJ7) / EVT1")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /칠번/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다른 Project와 비교" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다른 Project에서 불러오기" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "변경 이력" })).toBeInTheDocument();
  });

  it("tells the save result without [Project로 돌아가기]", async () => {
    show(FORM, { pathname: "/registrations/1", state: { saved: SAVED } });
    expect(await screen.findByText("✓ 저장했습니다 · 등록 완료 상태입니다")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Project로 돌아가기" })).not.toBeInTheDocument();
  });

  it("offers no shortcut to System 추가 for a predecessor not added yet", async () => {
    show({
      ...FORM,
      predecessors: [
        { ...PRED, systemId: 9, name: "TraceX", registrationId: null, status: null },
        { ...PRED, systemId: 10, name: "Pom", registrationId: 20, status: "IN_PROGRESS" },
      ],
    });
    expect(await screen.findByText("TraceX")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /추가/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /추가/ })).not.toBeInTheDocument();
    // a predecessor that is added still opens its S5 in the popup
    expect(screen.getByRole("link", { name: /Pom/ })).toHaveAttribute("href", "/registrations/20");
  });

  it("says which Revision lacks a PR predecessor, without 추가하러 가기", async () => {
    show({
      ...FORM,
      registration: {
        ...FORM.registration!,
        system: { id: 14, code: "PORTAL", name: "Portal", scope: "P" },
        revision: null,
        status: "IN_PROGRESS",
      },
      predecessors: [
        {
          ...PRED,
          systemId: 13,
          name: "POM",
          scope: "PR",
          registrationId: null,
          status: null,
          revisions: [{ revisionId: 6, revisionName: "EVT2", registrationId: null, status: null }],
        },
      ],
    });
    expect(
      await screen.findByText("EVT2에 POM이 추가되지 않았습니다(Portal의 선행 시스템)"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "추가하러 가기 →" })).not.toBeInTheDocument();
  });

  it("keeps 'enter it at the predecessor' for a blocked Link, but not 'add the predecessor'", async () => {
    const reuse = {
      mode: "LINK" as const,
      systemCode: "TRX",
      systemName: "TraceX",
      inputKey: "out",
    };
    const blocked = (predecessorRegistrationId: number | null): Form => ({
      ...FORM,
      sections: [
        {
          ...FORM.sections[0],
          inputs: [{ ...FORM.sections[0].inputs[0], inputKey: "path", label: "경로", reuse }],
        },
      ],
      linkIssues: [
        {
          inputKey: "path",
          item: null,
          detail: "PRED_EMPTY",
          predecessorSystemId: 9,
          predecessorRegistrationId,
        },
      ],
    });
    show(blocked(null));
    expect(await screen.findByLabelText(/경로/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "TraceX 추가 →" })).not.toBeInTheDocument();
  });

  it("goes back to the popup entry after deleting, not to the hub", async () => {
    const router = show();
    server.use(
      http.delete(`${API}/registrations/1`, ({ request }) =>
        new URL(request.url).searchParams.get("dryRun")
          ? HttpResponse.json({ deletable: true, successors: [] })
          : new HttpResponse(null, { status: 204 }),
      ),
    );
    await userEvent.click(await screen.findByRole("button", { name: "더보기" }));
    await userEvent.click(await screen.findByText("삭제"));
    await userEvent.click(await screen.findByRole("button", { name: "삭제" }));
    expect(await screen.findByText("팝업 진입")).toBeInTheDocument();
    expect(router.state.location.pathname + router.state.location.search).toBe(ENTRY);
  });
});
