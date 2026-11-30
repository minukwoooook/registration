import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import type { Hub } from "../../api/types";
import { server } from "../../mocks/server";
import { CARD } from "../../test/projectFixtures";
import { API, renderAt } from "../../test/render";
import { SystemPreviewDrawer } from "./SystemPreviewDrawer";

// Jira (P, Infra) and DVFS (PR, Power) are added; LibMgr is only recommended.
const HUB: Hub = {
  project: CARD,
  revisions: [
    { id: 11, name: "EVT1", milestones: [] },
    { id: 12, name: "EVT2", milestones: [] },
  ],
  commonSystems: [
    {
      systemId: 4,
      name: "Jira",
      group: "Infra",
      registrationId: 20,
      status: "IN_PROGRESS",
      missingCount: 0,
    },
    {
      systemId: 9,
      name: "LibMgr",
      group: null,
      registrationId: null,
      recommend: [{ kind: "DEFAULT_SYSTEM", successors: [] }],
    },
  ],
  revisionMatrix: [
    {
      systemId: 3,
      name: "DVFS",
      group: "Power",
      predecessors: [],
      defaultSystem: false,
      cells: {
        "11": { registrationId: 30, status: "INCOMPLETE", missingCount: 2 },
        "12": { registrationId: null },
      },
    },
  ],
  recommendedOnly: [],
};

function show(
  props: { group?: string; systemId?: number | null; scopeText?: string; hub?: Hub } = {},
) {
  server.use(http.get(`${API}/projects/1/hub`, () => HttpResponse.json(props.hub ?? HUB)));
  const onClose = vi.fn();
  renderAt(
    <SystemPreviewDrawer
      project={{ projectId: 1, name: "A-Chip Platform", displayName: "A칩" }}
      group={props.group ?? ""}
      systemId={props.systemId ?? null}
      scopeText={props.scopeText ?? ""}
      onClose={onClose}
      onLeave={vi.fn()}
    />,
  );
  return onClose;
}

describe("SystemPreviewDrawer (S1 System 빠른 확인)", () => {
  it("groups the added Systems by Project 공통 and Revision, each → S5", async () => {
    show();
    const common = await screen.findByRole("region", { name: "Per Project" });
    expect(within(common).getByText("Jira")).toBeInTheDocument();
    expect(within(common).getByText("Registered")).toBeInTheDocument();
    expect(within(common).queryByText("LibMgr")).not.toBeInTheDocument(); // not added
    const evt1 = screen.getByRole("region", { name: "EVT1" });
    expect(within(evt1).getByText("Needs input 2")).toBeInTheDocument();
    expect(within(evt1).getByRole("link", { name: "Enter details for DVFS EVT1" })).toHaveAttribute(
      "href",
      "/registrations/30",
    );
    expect(screen.queryByRole("region", { name: "EVT2" })).not.toBeInTheDocument(); // nothing added
    expect(screen.getByRole("link", { name: /See all on the Project page/ })).toHaveAttribute(
      "href",
      "/projects/1",
    );
  });

  it("keeps to the S1 System range and says so", async () => {
    show({ group: "Power", scopeText: "Power group" });
    expect(await screen.findByText("DVFS")).toBeInTheDocument();
    expect(screen.queryByText("Jira")).not.toBeInTheDocument();
    expect(
      screen.getByText(/Filtered to the System range from the list · Power group/),
    ).toBeInTheDocument();
  });

  it("tells an empty range from a Project with nothing added", async () => {
    show({ systemId: 99, scopeText: "OLD" });
    expect(await screen.findByText("No Systems added in this range.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Add System/ })).toHaveAttribute(
      "href",
      "/projects/1/systems/new",
    );
  });

  it("says when nothing is added at all", async () => {
    show({ hub: { ...HUB, commonSystems: [], revisionMatrix: [] } });
    expect(await screen.findByText("No Systems added yet.")).toBeInTheDocument();
  });

  it("closes", async () => {
    const onClose = show();
    await screen.findByText("Jira");
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });
});
