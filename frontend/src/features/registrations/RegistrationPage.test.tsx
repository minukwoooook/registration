import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Form } from "../../api/types";
import { setEmbedEntry } from "../../app/session";
import { server } from "../../mocks/server";
import { hangulIn } from "../../test/hangul";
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
    await userEvent.click(
      await screen.findByRole("button", { name: "Compare with other Projects" }),
    );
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
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("✓ Saved · Registered")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/registrations/1");
    expect(screen.getByRole("button", { name: "Saved ✓" })).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: "Go to first empty field" }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Back to Project page" }));
    expect(await screen.findByText("허브")).toBeInTheDocument();
  });

  it("tells how many required cells are left and jumps to the first empty one", async () => {
    Element.prototype.scrollIntoView = () => {};
    show();
    patchSaved({ status: "INCOMPLETE", missingCount: 2 });
    await userEvent.type(await screen.findByLabelText(/Jira/), "x");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Saved · 2 required fields left")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Go to first empty field" }));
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
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(screen.queryByText(/required field/)).not.toBeInTheDocument();
  });

  it("drops the banner as soon as the form is edited again", async () => {
    show();
    patchSaved({ status: "IN_PROGRESS", missingCount: 0 });
    await userEvent.type(await screen.findByLabelText(/Jira/), "DV-A");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("✓ Saved · Registered");
    await userEvent.type(screen.getByLabelText(/Jira/), "1");
    expect(screen.queryByText("✓ Saved · Registered")).not.toBeInTheDocument();
  });

  it("shows the banner once on arrival from the last System 추가 step", async () => {
    show(FORM, {
      pathname: "/registrations/1",
      state: { saved: { status: "INCOMPLETE", missingCount: 1 } },
    });
    expect(await screen.findByText("Saved · 1 required field left")).toBeInTheDocument();
  });

  it("shows no banner on a plain visit", async () => {
    show();
    await screen.findByLabelText(/Jira/);
    expect(screen.queryByText(/^(✓ )?Saved( ·|$)/)).not.toBeInTheDocument();
  });
});

describe("RegistrationPage (S5) · 자동 등록 안내", () => {
  const DEFAULT_SYS: Form = {
    ...FORM,
    registration: { ...FORM.registration!, origin: "DEFAULT_SYS" },
  };
  const NOTE = "This System was added automatically as a Default System";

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
    expect(await screen.findByText("This System is deactivated")).toBeInTheDocument();
    expect(screen.getByText("Deactivated by 김하늘 on 2026-10-10")).toBeInTheDocument();
    expect(screen.getByLabelText(/Jira/)).toBeDisabled();
    expect(screen.getByRole("button", { name: "Saved ✓" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Copy from another Project" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Reactivate" }));
    await waitFor(() => expect(screen.getByLabelText(/Jira/)).toBeEnabled());
    expect(screen.queryByText("This System is deactivated")).not.toBeInTheDocument();
  });

  it("keeps an active Registration editable", async () => {
    show();
    expect(await screen.findByLabelText(/Jira/)).toBeEnabled();
    expect(screen.queryByText("This System is deactivated")).not.toBeInTheDocument();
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
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findByText(
        "Saved, but these checks failed verification and were unticked: 권한 확인 (권한 없음)",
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
    await userEvent.click(await screen.findByRole("button", { name: "More actions" }));
    await userEvent.click(await screen.findByText("Deactivate"));
    expect(
      await screen.findByText(
        "Deactivating removes it from this Project's support. You can reactivate it any time.",
      ),
    ).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Deactivate" }));
    await waitFor(() => expect(called).toBe("deactivate"));
  });

  it("offers 비활성 해제 when deactivated", async () => {
    show({ ...FORM, registration: { ...FORM.registration!, status: "DEACTIVATED" } });
    await userEvent.click(await screen.findByRole("button", { name: "More actions" }));
    expect(await screen.findByRole("menuitem", { name: "Reactivate" })).toBeInTheDocument();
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
    await userEvent.click(await screen.findByRole("button", { name: "More actions" }));
    await userEvent.click(await screen.findByText("Delete"));
    expect(
      (await screen.findAllByText("Delete Bus Config from this Project (EVT1)?"))[0],
    ).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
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
    await userEvent.click(await screen.findByRole("button", { name: "More actions" }));
    await userEvent.click(await screen.findByText("Delete"));
    expect(
      await screen.findByText(
        "1 successor that links to Bus Config will lose the link: Perf (칠번 / EVT1)",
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
      const line = await screen.findByText("POM isn't added to EVT2 (required by Portal)");
      expect(line).toHaveAttribute(
        "title",
        "If this Revision doesn't need POM, add it and then deactivate it",
      );
      expect(screen.queryByText(/POM isn't added to EVT1/)).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole("link", { name: "Add it →" }));
      expect(router.state.location.pathname + router.state.location.search).toBe(
        "/projects/7/systems/new?revision=6&system=13",
      );
    });

    it("fits the particle to the predecessor's name", async () => {
      show(portal("IN_PROGRESS", { name: "Jira" }));
      const line = await screen.findByText("Jira isn't added to EVT2 (required by Portal)");
      expect(line).toHaveAttribute(
        "title",
        "If this Revision doesn't need Jira, add it and then deactivate it",
      );
    });

    it.each(["DONE", "DEACTIVATED"])("says nothing once this registration is %s", async (s) => {
      show(portal(s));
      await screen.findByText("Portal");
      expect(screen.queryByText(/POM isn't added to/)).not.toBeInTheDocument();
    });

    it("says nothing when the predecessor cannot be registered", async () => {
      show(portal("IN_PROGRESS", { available: false, unavailableReason: "NOT_IN_USE" }));
      await screen.findByText("Can't add (Retired)");
      expect(screen.queryByText(/POM isn't added to/)).not.toBeInTheDocument();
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
      expect(await screen.findByText("1 needed")).toBeInTheDocument();
      await userEvent.click(screen.getByRole("link", { name: "Enter in TraceX →" }));
      expect(router.state.location.search).toBe("?focus=out");
      const field = (await screen.findByLabelText(/출력/)).closest("[data-input]")!;
      expect(field).toHaveAttribute("data-focused", "true");
    });

    it("opens S4 for an unregistered predecessor, in this Revision", async () => {
      const router = show(blocked(null));
      await userEvent.click(await screen.findByRole("link", { name: "Add TraceX →" }));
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
      await userEvent.click(screen.getByRole("button", { name: "Save" }));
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
    await userEvent.click(await screen.findByRole("button", { name: "More actions" }));
    await userEvent.click(await screen.findByText("Delete"));
    expect(
      await screen.findByText(
        "Only an ADMIN can delete a System with values you entered or copied.",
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
    await userEvent.click(await screen.findByRole("button", { name: "History" }));
    expect(await screen.findByText("No history yet")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Back to form" }));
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
    await userEvent.click(await screen.findByRole("button", { name: "Copy from another Project" }));
    await userEvent.click(await screen.findByRole("button", { name: "Preview A칩 / EVT1" }));
    await userEvent.click(await screen.findByRole("button", { name: "Apply" }));
    expect(await screen.findByLabelText(/Jira/)).toHaveValue("DV-C");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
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
    expect(screen.getByText("Needs input 1")).toBeInTheDocument();
    expect(screen.getByText("v2")).toBeInTheDocument();
    expect(screen.getByText("Defaults to PRA Date 2026-12-31")).toBeInTheDocument();
  });

  it("goes back to its Project's hub, wherever it was opened from", async () => {
    const router = show();
    const hub = await screen.findByRole("link", { name: "Go to 칠번 Project page" });
    expect(hub).toHaveTextContent("칠번 Project page"); // a destination, not a back arrow
    expect(hub).not.toHaveTextContent("←");
    await userEvent.click(hub);
    expect(router.state.location.pathname).toBe("/projects/7");
  });

  it("says PRA 미정 when there is no default end", async () => {
    show({ ...FORM, registration: { ...FORM.registration!, supportEndDefault: null } });
    expect(await screen.findByText("No default end (PRA not set)")).toBeInTheDocument();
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
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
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
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Invalid format")).toBeInTheDocument();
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
    await userEvent.type(await screen.findByLabelText("Support end"), "2026-10-01");
    await userEvent.click(screen.getByRole("button", { name: "Save period" }));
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
    expect(within(lines[0]).getByText("Needs input 1")).toBeInTheDocument();
    expect(within(lines[0]).getByText("v2")).toBeInTheDocument();
    expect(within(lines[1]).getByRole("link", { name: "칠번 (PRJ7)" })).toBeInTheDocument();
    expect(within(lines[2]).getByRole("link", { name: /TraceX/ })).toBeInTheDocument();
    const actions = header.querySelector(".reg-page-actions") as HTMLElement;
    for (const name of [
      "Copy from another Project",
      "Compare with other Projects",
      "History",
      "More actions",
    ])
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
    expect(column()).toContainElement(screen.getByText(/POM isn't added to EVT2/));
    expect(column()).toContainElement(screen.getByLabelText("Support start"));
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
    await userEvent.click(await screen.findByRole("button", { name: "History" }));
    const history = await screen.findByText("No history yet");
    expect(column()).toContainElement(screen.getByLabelText("Support start"));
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
    expect(screen.getByRole("button", { name: "Compare with other Projects" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy from another Project" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "History" })).toBeInTheDocument();
  });

  it("tells the save result without [Project로 돌아가기]", async () => {
    show(FORM, { pathname: "/registrations/1", state: { saved: SAVED } });
    expect(await screen.findByText("✓ Saved · Registered")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Back to Project page" })).not.toBeInTheDocument();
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
    expect(screen.queryByRole("link", { name: /추가|Add/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /추가|Add/ })).not.toBeInTheDocument();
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
      await screen.findByText("POM isn't added to EVT2 (required by Portal)"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Add it →" })).not.toBeInTheDocument();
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
    expect(screen.queryByRole("link", { name: "Add TraceX →" })).not.toBeInTheDocument();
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
    await userEvent.click(await screen.findByRole("button", { name: "More actions" }));
    await userEvent.click(await screen.findByText("Delete"));
    await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
    expect(await screen.findByText("팝업 진입")).toBeInTheDocument();
    expect(router.state.location.pathname + router.state.location.search).toBe(ENTRY);
  });
});

// P9zze (ADR-0040): S5 is in English. Data keeps its own language: the Project display name, the
// ADMIN's Section name, user names.
describe("RegistrationPage in English (P9zze)", () => {
  const DATA = ["칠번", "공통", "김하늘"];
  const PORTAL: Form = {
    ...FORM,
    registration: {
      ...FORM.registration!,
      system: { id: 3, code: "PORTAL", name: "Portal", scope: "P" },
      revision: null,
      supportEndDefault: null,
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
      },
      { ...PRED, systemId: 9, name: "TraceX", registrationId: null, status: null },
      {
        ...PRED,
        systemId: 10,
        name: "Yotta",
        registrationId: null,
        status: null,
        available: false,
        unavailableReason: "NOT_IN_USE",
      },
    ],
  };
  const clickLast = (name: string) =>
    waitFor(
      async () => {
        await userEvent.click(screen.getAllByRole("button", { name }).at(-1)!);
      },
      { timeout: 5000 },
    );

  it("shows no Korean in the header, notices, menu and delete question", async () => {
    show(PORTAL, { pathname: "/registrations/1", state: { autoRegistered: true } });
    server.use(
      http.delete(`${API}/registrations/1`, () =>
        HttpResponse.json({
          deletable: true,
          successors: [
            {
              registrationId: 31,
              systemName: "Perf",
              projectDisplayName: "칠번",
              revisionName: null,
            },
          ],
        }),
      ),
    );
    await screen.findByText("POM isn't added to EVT2 (required by Portal)");
    expect(hangulIn(document.body, DATA)).toEqual([]);

    await userEvent.click(screen.getByRole("button", { name: /1\/2 added/ }));
    await screen.findByText("POM (per Revision)");
    await userEvent.click(screen.getByRole("button", { name: "More actions" }));
    await screen.findByText("Deactivate");
    expect(hangulIn(document.body, DATA)).toEqual([]);

    await userEvent.click(screen.getByText("Delete"));
    await screen.findByText(/will lose the link/);
    expect(hangulIn(document.body, DATA)).toEqual([]);
  });

  it("shows no Korean in the save banner and the deactivate question", async () => {
    show();
    patchSaved({ status: "INCOMPLETE", missingCount: 1 });
    await userEvent.type(await screen.findByLabelText(/Jira/), "x");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Saved · 1 required field left");
    expect(hangulIn(document.body, DATA)).toEqual([]);

    await userEvent.click(screen.getByRole("button", { name: "More actions" }));
    await userEvent.click(await screen.findByText("Deactivate"));
    await screen.findAllByText("Deactivate this System?");
    expect(hangulIn(document.body, DATA)).toEqual([]);
    await clickLast("Cancel");
  });

  it("shows no Korean on a deactivated one, nor when a PM cannot delete it", async () => {
    show({
      ...FORM,
      registration: {
        ...FORM.registration!,
        status: "DEACTIVATED",
        deactivatedBy: "김하늘",
        deactivatedAt: "2026-10-10T01:00:00",
      },
    });
    server.use(
      http.delete(`${API}/registrations/1`, () =>
        HttpResponse.json({ deletable: false, successors: [] }),
      ),
    );
    await screen.findByText("This System is deactivated");
    expect(hangulIn(document.body, DATA)).toEqual([]);
    await userEvent.click(screen.getByRole("button", { name: "More actions" }));
    await userEvent.click(await screen.findByText("Delete"));
    await screen.findAllByText("This System can't be deleted");
    expect(hangulIn(document.body, DATA)).toEqual([]);
  });

  it("shows no Korean in the history and the copy dialog", async () => {
    show();
    server.use(
      http.get(`${API}/registrations/1/history`, () =>
        HttpResponse.json({
          entries: [
            {
              kind: "VALUE",
              at: "2026-09-30T10:00:00",
              by: "pm01",
              byName: "김하늘",
              inputKey: "jira_key",
              label: "Jira",
              item: null,
              valueSeq: 1,
              oldValue: null,
              newValue: "DV-B",
              source: "COPY",
            },
            ...(
              [
                ["CREATE", null, "PREDECESSOR", null],
                ["STATUS", "INCOMPLETE", "IN_PROGRESS", "PRA_CHANGE"],
                ["ITEM", "CPU", null, null],
                ["DEACTIVATE", null, "Y", null],
                ["SUPPORT_PERIOD", null, "2026-12-31", null],
                ["VERSION", "1", "2", null],
              ] as const
            ).map(([eventType, fromValue, toValue, reason]) => ({
              kind: "EVENT",
              at: "2026-09-30T09:00:00",
              by: "pm01",
              byName: "김하늘",
              eventType,
              fromValue,
              toValue,
              reason,
            })),
          ],
          nextCursor: "c1",
        }),
      ),
      http.get(`${API}/registrations/1/copy-sources`, () =>
        HttpResponse.json([
          {
            registrationId: 40,
            projectDisplayName: "칠번",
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
          itemsAdded: ["CPU"],
          unmatchedItems: [{ name: "GPU" }],
          skipped: [
            { inputKey: "a", item: null, reason: "LINK" },
            { inputKey: "b", item: null, reason: "PREFILL" },
            { inputKey: "c", item: null, reason: "NOT_IN_VERSION" },
          ],
        }),
      ),
    );
    await userEvent.click(await screen.findByRole("button", { name: "History" }));
    await screen.findByText("Show more");
    expect(hangulIn(document.body, DATA)).toEqual([]);

    await userEvent.click(screen.getByRole("button", { name: "Back to form" }));
    await userEvent.click(await screen.findByRole("button", { name: "Copy from another Project" }));
    await userEvent.click(await screen.findByRole("button", { name: "Preview 칠번 / EVT1" }));
    await screen.findByText(/to overwrite/);
    expect(hangulIn(document.body, DATA)).toEqual([]);
  });
});
