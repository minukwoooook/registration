import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import { message } from "antd";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EmbedLookup, Form, Hub } from "../../api/types";
import { server } from "../../mocks/server";
import { hangulIn } from "../../test/hangul";
import { CARD, LOOKUPS } from "../../test/projectFixtures";
import { API, newQueryClient } from "../../test/render";
import { EmbedEntryPage } from "./EmbedEntryPage";

const ENTRY = "/embed/registration?projectCode=PRJ1&systemCode=BUSCFG&revisionName=evt2";

const FOUND: EmbedLookup = {
  projectId: 1,
  systemId: 3,
  scope: "PR",
  revisionId: 6,
  revisionName: "EVT2",
  registrationId: null,
  available: true,
  unavailableReason: null,
};

const HUB: Hub = {
  project: { ...CARD, id: 1 },
  revisions: [{ id: 6, name: "EVT2", milestones: [] }],
  commonSystems: [],
  revisionMatrix: [],
  recommendedOnly: [],
};

const NEW_FORM: Form = {
  registration: null,
  versionId: 12,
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
          inputKey: "a",
          type: "TEXT",
          label: "A 값",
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
  missing: [],
};

const CREATED = {
  id: 9,
  status: "IN_PROGRESS",
  missingCount: 0,
  invalidated: [],
  linkedUpdated: 0,
  warnings: [],
};

function Registration() {
  const { pathname, state } = useLocation();
  return <p data-testid="s5">{`${pathname} ${JSON.stringify(state)}`}</p>;
}

function show(found: EmbedLookup | (() => Response) = FOUND, entry = ENTRY) {
  server.use(
    http.get(`${API}/embed/registration`, () =>
      typeof found === "function" ? found() : HttpResponse.json(found),
    ),
    http.get(`${API}/lookups`, () =>
      HttpResponse.json({
        ...LOOKUPS,
        systems: [{ systemId: 3, name: "Bus Config", scope: "PR", group: null }],
      }),
    ),
    http.get(`${API}/projects/1/hub`, () => HttpResponse.json(HUB)),
  );
  const router = createMemoryRouter(
    [
      { path: "/embed/registration", element: <EmbedEntryPage /> },
      { path: "/registrations/:regId", element: <Registration /> },
    ],
    { initialEntries: [entry] },
  );
  render(
    <QueryClientProvider client={newQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const fail = (status: number, field: string, reason: string) => () =>
  HttpResponse.json(
    {
      code: status === 404 ? "NOT_FOUND" : "VALIDATION_FAILED",
      message: "x",
      fields: [{ field, reason }],
    },
    { status },
  );

describe("EmbedEntryPage (S5-E)", () => {
  // antd's static message container does not survive the per-test body reset (test/setup.ts).
  afterEach(() => vi.restoreAllMocks());

  it("asks for the Registration by the codes it was opened with", async () => {
    let asked: URLSearchParams | undefined;
    server.use(
      http.get(`${API}/embed/registration`, ({ request }) => {
        asked = new URL(request.url).searchParams;
        return HttpResponse.json({ ...FOUND, registrationId: 31 });
      }),
    );
    const router = createMemoryRouter(
      [
        { path: "/embed/registration", element: <EmbedEntryPage /> },
        { path: "/registrations/:regId", element: <Registration /> },
      ],
      { initialEntries: [ENTRY] },
    );
    render(
      <QueryClientProvider client={newQueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await screen.findByTestId("s5");
    expect(Object.fromEntries(asked!)).toEqual({
      projectCode: "PRJ1",
      systemCode: "BUSCFG",
      revisionName: "evt2",
    });
  });

  it.each([
    ["projectId=7", { projectId: "7" }],
    ["plmCode=PLM-B", { plmCode: "PLM-B" }],
    ["projectCode=TWIN&projectName=Beta", { projectCode: "TWIN", projectName: "Beta" }],
  ])("passes on the Project key it was opened with (%s)", async (key, sent) => {
    let asked: URLSearchParams | undefined;
    server.use(
      http.get(`${API}/embed/registration`, ({ request }) => {
        asked = new URL(request.url).searchParams;
        return HttpResponse.json({ ...FOUND, registrationId: 31 });
      }),
    );
    const router = createMemoryRouter(
      [
        { path: "/embed/registration", element: <EmbedEntryPage /> },
        { path: "/registrations/:regId", element: <Registration /> },
      ],
      { initialEntries: [`/embed/registration?${key}&systemCode=BUSCFG`] },
    );
    render(
      <QueryClientProvider client={newQueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await screen.findByTestId("s5");
    expect(Object.fromEntries(asked!)).toEqual({ ...sent, systemCode: "BUSCFG" });
  });

  it("opens the S5 of a Registration that exists, replacing the entry", async () => {
    const router = show({ ...FOUND, registrationId: 31 });
    expect(await screen.findByTestId("s5")).toHaveTextContent("/registrations/31");
    expect(router.state.historyAction).toBe("REPLACE");
  });

  it("shows the input step of that one System, with no way back to the System picker", async () => {
    server.use(http.get(`${API}/systems/3/new-form`, () => HttpResponse.json(NEW_FORM)));
    show();
    expect(await screen.findByRole("heading", { name: "Bus Config" })).toBeInTheDocument();
    expect(screen.getByText("A칩 (PRJ1) / EVT2")).toBeInTheDocument();
    expect(
      screen.getByText("Not saved yet. The System is added when you save."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save and add" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "← Choose System" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Skip this System" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enter later" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("adds it with POST /registrations in an existing Revision, then opens its S5", async () => {
    let body: unknown;
    server.use(
      http.get(`${API}/systems/3/new-form`, ({ request }) => {
        const q = new URL(request.url).searchParams;
        expect([q.get("revisionId"), q.get("revisionName")]).toEqual(["6", null]);
        return HttpResponse.json(NEW_FORM);
      }),
      http.post(`${API}/registrations`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(CREATED, { status: 201 });
      }),
    );
    show();
    await userEvent.type(await screen.findByLabelText(/A 값/), "x");
    await userEvent.click(screen.getByRole("button", { name: "Save and add" }));
    await waitFor(() =>
      expect(body).toEqual({
        systemId: 3,
        projectId: 1,
        revisionId: 6,
        changes: [{ inputKey: "a", item: null, values: ["x"] }],
        itemsAdded: [],
        itemsRemoved: [],
      }),
    );
    expect(await screen.findByTestId("s5")).toHaveTextContent(
      '/registrations/9 {"saved":{"status":"IN_PROGRESS","missingCount":0}}',
    );
  });

  it("previews a Revision not added yet by name and adds it with the save", async () => {
    let body: unknown;
    let previewed: URLSearchParams | undefined;
    server.use(
      http.get(`${API}/systems/3/new-form`, ({ request }) => {
        previewed = new URL(request.url).searchParams;
        return HttpResponse.json(NEW_FORM);
      }),
      http.post(`${API}/embed/registrations`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(CREATED, { status: 201 });
      }),
    );
    show({ ...FOUND, revisionId: null, revisionName: "EVT2" });
    expect(
      await screen.findByText(
        "EVT2 doesn't exist in this Project yet. Saving adds the Revision and its Default Systems.",
      ),
    ).toBeInTheDocument();
    expect([previewed!.get("revisionId"), previewed!.get("revisionName")]).toEqual([null, "EVT2"]);
    await userEvent.type(screen.getByLabelText(/A 값/), "x");
    await userEvent.click(screen.getByRole("button", { name: "Save and add" }));
    await waitFor(() =>
      expect(body).toEqual({
        systemId: 3,
        projectId: 1,
        revisionName: "EVT2",
        changes: [{ inputKey: "a", item: null, values: ["x"] }],
        itemsAdded: [],
        itemsRemoved: [],
      }),
    );
    expect(await screen.findByTestId("s5")).toHaveTextContent("/registrations/9");
  });

  it("runs query options against the Revision name before it exists", async () => {
    let asked: unknown;
    const dropdown = {
      inputKey: "pd",
      type: "DROPDOWN" as const,
      label: "Power Domain",
      required: false,
      attrs: [{ key: "option_source", values: ["QUERY"] }],
      options: [],
      dependsOn: [],
    };
    server.use(
      http.get(`${API}/systems/3/new-form`, () =>
        HttpResponse.json({
          ...NEW_FORM,
          sections: [{ ...NEW_FORM.sections[0], inputs: [dropdown] }],
        }),
      ),
      http.post(`${API}/runtime/options`, async ({ request }) => {
        asked = await request.json();
        return HttpResponse.json({
          options: [{ value: "PD_MAIN", label: "Main" }],
          truncated: false,
        });
      }),
    );
    show({ ...FOUND, revisionId: null, revisionName: "EVT2" });
    await userEvent.click(await screen.findByLabelText(/Power Domain/));
    expect(await screen.findByTitle("Main")).toBeInTheDocument();
    expect(asked).toEqual({
      systemId: 3,
      versionId: 12,
      projectId: 1,
      revisionId: null,
      revisionName: "EVT2",
      inputKey: "pd",
      item: null,
      formValues: { common: {}, item: {} },
    });
  });

  it("goes to the Registration someone else added meanwhile", async () => {
    let asked = 0;
    server.use(
      http.get(`${API}/systems/3/new-form`, () => HttpResponse.json(NEW_FORM)),
      http.post(`${API}/registrations`, () =>
        HttpResponse.json(
          { code: "RULE_VIOLATION", message: "이미 추가된 System입니다", fields: [] },
          { status: 409 },
        ),
      ),
    );
    const info = vi.spyOn(message, "info");
    show(() => {
      asked += 1;
      return HttpResponse.json(asked === 1 ? FOUND : { ...FOUND, registrationId: 44 });
    });
    await userEvent.type(await screen.findByLabelText(/A 값/), "x");
    await userEvent.click(screen.getByRole("button", { name: "Save and add" }));
    expect(await screen.findByTestId("s5")).toHaveTextContent("/registrations/44");
    expect(info).toHaveBeenCalledWith("Someone else added it first");
  });

  it("shows the refusal when the conflict is not a Registration added meanwhile", async () => {
    server.use(
      http.get(`${API}/systems/3/new-form`, () => HttpResponse.json(NEW_FORM)),
      http.post(`${API}/embed/registrations`, () =>
        HttpResponse.json(
          {
            code: "RULE_VIOLATION",
            message: "사용 중지된 System은 새로 추가할 수 없습니다",
            fields: [],
          },
          { status: 409 },
        ),
      ),
    );
    const error = vi.spyOn(message, "error");
    show({ ...FOUND, revisionId: null, revisionName: "EVT2" });
    await userEvent.type(await screen.findByLabelText(/A 값/), "x");
    await userEvent.click(screen.getByRole("button", { name: "Save and add" }));
    await waitFor(() =>
      expect(error).toHaveBeenCalledWith("사용 중지된 System은 새로 추가할 수 없습니다"),
    );
    expect(screen.queryByTestId("s5")).not.toBeInTheDocument();
  });

  it.each([
    [fail(404, "projectCode", "NOT_FOUND"), "Project PRJ1 not found"],
    [fail(404, "systemCode", "NOT_FOUND"), "System BUSCFG not found"],
    [
      fail(400, "revisionName", "REQUIRED"),
      "This is a per-Revision System, so a Revision is required",
    ],
    [
      () =>
        HttpResponse.json(
          {
            code: "RULE_VIOLATION",
            message: "x",
            fields: [{ field: "projectCode", reason: "AMBIGUOUS" }],
          },
          { status: 409 },
        ),
      "More than one Project uses code PRJ1. The System page must also send the Project NickName.",
    ],
    [fail(400, "project", "ONE_KEY_REQUIRED"), "The System page sent an invalid Project reference"],
  ])("only says what is wrong, with nowhere to go (%#)", async (answer, text) => {
    show(answer);
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("says a shared PLM Project Code names no single Project (ADR-0048)", async () => {
    show(fail(409, "plmCode", "AMBIGUOUS"), "/embed/registration?plmCode=PLM-1&systemCode=BUSCFG");
    expect(
      await screen.findByText(
        "More than one Project uses PLM Project Code PLM-1. The System page must send the Project ID or the Project Code and NickName.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("names the Project by the key it was opened with when it is not found", async () => {
    show(fail(404, "plmCode", "NOT_FOUND"), "/embed/registration?plmCode=PLM-9&systemCode=BUSCFG");
    expect(await screen.findByText("Project PLM-9 not found")).toBeInTheDocument();
  });

  it.each([
    ["NOT_PUBLISHED", "Bus Config can't be added (Not published)"],
    ["NOT_IN_USE", "Bus Config can't be added (Retired)"],
  ])("says a System that cannot be added (%s) cannot be", async (reason, text) => {
    show({ ...FOUND, available: false, unavailableReason: reason });
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("says what failed instead of waiting forever when the Project cannot be read", async () => {
    show();
    server.use(
      http.get(`${API}/projects/1/hub`, () =>
        HttpResponse.json(
          { code: "NOT_FOUND", message: "Project가 없습니다", fields: [] },
          { status: 404 },
        ),
      ),
    );
    expect(await screen.findByText("Project가 없습니다")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});

// P9zze (ADR-0040): the popup entry is in English. Data keeps its own language: the Project
// display name, the ADMIN's Section name and label.
describe("EmbedEntryPage in English (P9zze)", () => {
  const DATA = ["A칩", "공통", "A 값"];

  it("shows no Korean on the input step of a Revision not added yet", async () => {
    server.use(http.get(`${API}/systems/3/new-form`, () => HttpResponse.json(NEW_FORM)));
    show({ ...FOUND, revisionId: null, revisionName: "EVT2" });
    await screen.findByText(/Saving adds the Revision/);
    expect(hangulIn(document.body, DATA)).toEqual([]);
  });

  it.each([
    fail(404, "projectCode", "NOT_FOUND"),
    fail(404, "systemCode", "NOT_FOUND"),
    fail(400, "revisionName", "REQUIRED"),
    () => HttpResponse.json({ ...FOUND, available: false, unavailableReason: "NOT_IN_USE" }),
  ])("shows no Korean when it only says what is wrong (%#)", async (answer) => {
    show(answer);
    await screen.findByText(/not found|is required|can't be added/);
    expect(hangulIn(document.body, DATA)).toEqual([]);
  });
});
