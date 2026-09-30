import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import type { Form } from "../../api/types";
import { server } from "../../mocks/server";
import { LOOKUPS } from "../../test/projectFixtures";
import { API, newQueryClient } from "../../test/render";
import { RegistrationPage } from "./RegistrationPage";

const FORM: Form = {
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

function show(form: Form = FORM) {
  server.use(
    http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
    http.get(`${API}/registrations/1/form`, () => HttpResponse.json(form)),
  );
  const router = createMemoryRouter(
    [{ path: "/registrations/:regId", element: <RegistrationPage /> }],
    {
      initialEntries: ["/registrations/1"],
    },
  );
  render(
    <QueryClientProvider client={newQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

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
    expect(screen.getByText("비우면 MTO 2026-12-31")).toBeInTheDocument();
  });

  it("says MTO 미정 when there is no default end", async () => {
    show({ ...FORM, registration: { ...FORM.registration!, supportEndDefault: null } });
    expect(await screen.findByText("비우면 종료일 없음 (MTO 미정)")).toBeInTheDocument();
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
