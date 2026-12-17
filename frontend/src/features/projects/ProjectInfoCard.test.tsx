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
  registrationCount = 0,
) {
  renderAt(
    <ProjectInfoCard
      card={card}
      lookups={LOOKUPS}
      registrationCount={registrationCount}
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
    expect(screen.getByText("Close this Project?")).toHaveAttribute(
      "title",
      "The PRA Date has passed",
    );
  });

  it("shows the PRA Date", () => {
    show();
    expect(screen.getByText("2026-12-15").parentElement).toHaveTextContent("PRA Date");
  });

  it("explains next to the PRA Date that it is the default support end", async () => {
    show();
    await userEvent.hover(screen.getByRole("button", { name: "About PRA Date" }));
    expect(
      await screen.findByText(
        "Systems without their own end date use this Project's PRA Date as their support end. After that date they change to Support ended.",
      ),
    ).toBeInTheDocument();
  });

  it("says PRA 미정 when the project has no PRA Date", () => {
    show({ ...CARD, praDate: null });
    expect(screen.getByText("PRA not set")).toBeInTheDocument();
  });

  it("shows no close suggestion otherwise", () => {
    show();
    expect(screen.queryByText("Close this Project?")).not.toBeInTheDocument();
  });

  it("shows the project under its code, with NickName, PLM name and attributes", () => {
    show();
    // The code, not the PLM name: Projects may share a PLM Project (ADR-0048).
    expect(screen.getByRole("heading", { name: "PRJ1" })).toBeInTheDocument();
    expect(screen.getByText("A-Chip")).toBeInTheDocument();
    expect(screen.getByText("A-Chip Platform").parentElement).toHaveTextContent("PLM Project Name");
    expect(screen.queryByText(/공통명/)).not.toBeInTheDocument();
    expect(screen.getByText("SoC")).toBeInTheDocument();
    expect(screen.getByText("System LSI")).toBeInTheDocument();
    expect(screen.getByText("Ongoing")).toBeInTheDocument();
    expect(screen.getByText("PLM-0012").parentElement).toHaveTextContent("PLM Project Code");
    expect(screen.queryByText(/Differs from PLM/)).not.toBeInTheDocument();
  });

  it("keeps the code and NickName when there is no PLM name (a LOCAL Project)", () => {
    show({ ...CARD, plmName: null, source: "LOCAL" });
    expect(screen.getByRole("heading", { name: "PRJ1" })).toBeInTheDocument();
    expect(screen.getByText("A-Chip")).toBeInTheDocument();
    expect(screen.getByText(/^PLM Project Name/)).toHaveTextContent("PLM Project Name ─");
  });

  it("shows no related teams or team aliases (ADMIN maps them in 기준 정보)", () => {
    show();
    expect(screen.queryByText(/related teams/)).not.toBeInTheDocument();
    expect(screen.queryByText(/team aliases/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "관리" })).not.toBeInTheDocument();
  });

  it("has no 코드 변경 in the menu: the code is edited in 편집", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: "Project menu" }));
    expect(await screen.findByRole("menuitem", { name: "Mark as closed" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "코드 변경" })).not.toBeInTheDocument();
  });

  it("resyncs only the fields ticked in the comparison", async () => {
    const seen = capture("post", "/projects/1/resync");
    const { onChanged } = show({
      ...CARD,
      erpDiff: [
        { field: "plmName", ours: "A-Chip Platform", erp: "v2" },
        { field: "praDate", ours: "2026-12-15", erp: "2027-01-31" },
      ],
    });
    expect(screen.getByText("Differs from PLM: 2")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Compare & resync" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("v2")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("checkbox", { name: "PLM Project Name" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Update from PLM" }));
    await waitFor(() => expect(seen.body).toEqual({ fields: ["plmName"] }));
    expect(onChanged).toHaveBeenCalled();
  });

  it("names a PRA Date difference in the comparison", async () => {
    show({ ...CARD, erpDiff: [{ field: "praDate", ours: "2026-12-15", erp: "2027-01-31" }] });
    await userEvent.click(screen.getByRole("button", { name: "Compare & resync" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("checkbox", { name: "PRA Date" })).toBeInTheDocument();
  });

  it("says when no ERP row has our PLM code, instead of comparing", () => {
    show({ ...CARD, source: "ERP", erpRowMissing: true });
    expect(
      screen.getByText("PLM Project Code not found in PLM · Fix it in Edit to compare"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Compare & resync" })).not.toBeInTheDocument();
  });

  const EDIT_LABELS = [
    "Product Type",
    "PLM Project Name",
    "PLM Project Code",
    "Project NickName",
    "Project Code",
    "PRA Date",
  ];
  const LOCKED = EDIT_LABELS.filter(
    (l) => l !== "Project NickName" && l !== "Project Code" && l !== "PRA Date",
  );

  async function openEdit(card: ProjectCard = CARD) {
    show(card);
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    return screen.findByRole("dialog");
  }

  it("lists the edit fields in form order with Project NickName, Project Code and PRA Date required", async () => {
    const dialog = await openEdit();
    const labels = [...dialog.querySelectorAll("label")].map((l) => l.textContent);
    expect(labels.slice(0, 6)).toEqual(EDIT_LABELS);
    const required = [...dialog.querySelectorAll("label.ant-form-item-required")];
    expect(required.map((l) => l.textContent)).toEqual([
      "Project NickName",
      "Project Code",
      "PRA Date",
    ]);
  });

  it("shows the same examples and Project Code help as the new form (P9zzj)", async () => {
    const dialog = within(await openEdit({ ...CARD, source: "LOCAL" }));
    expect(dialog.getByLabelText("PLM Project Name")).toHaveAttribute(
      "placeholder",
      "e.g. PG-xxx, xxx-B01, xxx-D01",
    );
    expect(dialog.getByLabelText("PLM Project Code")).toHaveAttribute(
      "placeholder",
      "e.g. RGExxxx-01CS",
    );
    expect(dialog.getByLabelText("Project NickName")).toHaveAttribute("placeholder", "e.g. Thetis");
    expect(dialog.getByLabelText("Project Code")).toHaveAttribute("placeholder", "e.g. S5x9999");
    await userEvent.hover(dialog.getByLabelText("About Project Code"));
    expect(await screen.findByText("The code used in the Perforce depot path")).toBeInTheDocument();
  });

  it("locks the ERP values of a linked ERP project, but never the PRA Date", async () => {
    const dialog = await openEdit();
    for (const l of LOCKED) expect(within(dialog).getByLabelText(l)).toBeDisabled();
    expect(within(dialog).getByLabelText("Project NickName")).toBeEnabled();
    expect(within(dialog).getByLabelText("Project Code")).toBeEnabled();
    expect(within(dialog).getByLabelText("PRA Date")).toBeEnabled();
  });

  it("cannot save without a PRA Date and sends a changed one", async () => {
    const seen = capture("patch", "/projects/1");
    const dialog = await openEdit({ ...CARD, praDate: null });
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText("PRA Date"), {
      target: { value: "2027-02-28" },
    });
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(seen.body).toMatchObject({ praDate: "2027-02-28" }));
  });

  it("unlocks a value the ERP row lacks", async () => {
    const dialog = await openEdit({
      ...CARD,
      erpDiff: [{ field: "plmName", ours: "A-Chip Platform", erp: null }],
    });
    expect(within(dialog).getByLabelText("PLM Project Name")).toBeEnabled();
    expect(within(dialog).getByLabelText("Product Type")).toBeDisabled();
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
    await userEvent.clear(within(dialog).getByLabelText("PLM Project Name"));
    await userEvent.type(within(dialog).getByLabelText("PLM Project Name"), "A-Chip v2");
    await userEvent.clear(within(dialog).getByLabelText("담당 사업부"));
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(seen.body).toEqual({
        name: "A-Chip 2",
        productType: "SOC",
        plmCode: "PLM-0012",
        plmName: "A-Chip v2",
        praDate: "2026-12-15",
        attrs: { owner_div: null },
      }),
    );
  });

  it("changes the code through the code API only when it changed", async () => {
    const code = capture("patch", "/projects/1/code");
    const patch = capture("patch", "/projects/1");
    const { onChanged } = show();
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("This change is recorded in history.")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Project Code")).toHaveValue(CARD.code);
    await userEvent.clear(within(dialog).getByLabelText("Project Code"));
    await userEvent.type(within(dialog).getByLabelText("Project Code"), "PRJ9");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    // The NickName goes with it: the code + NickName pair is checked at once (ADR-0044).
    expect(code.body).toEqual({ code: "PRJ9", name: CARD.name });
    expect(patch.body).toMatchObject({ name: CARD.name });
  });

  it("does not call the code API when the code is unchanged", async () => {
    const code = capture("patch", "/projects/1/code");
    const patch = capture("patch", "/projects/1");
    const { onChanged } = show();
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Save" }),
    );
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(code.body).toBeUndefined();
    expect(patch.body).toBeDefined();
  });

  it("links to the project already using a new code and saves nothing else", async () => {
    const patch = capture("patch", "/projects/1");
    server.use(
      http.patch(`${API}/projects/1/code`, () =>
        HttpResponse.json(
          {
            code: "RULE_VIOLATION",
            message: "Another Project already uses this code",
            fields: [{ field: "code", reason: "IN_USE", detail: "7" }],
          },
          { status: 409 },
        ),
      ),
    );
    const { onChanged } = show();
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.clear(within(dialog).getByLabelText("Project Code"));
    await userEvent.type(within(dialog).getByLabelText("Project Code"), "PRJ7");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByRole("link", { name: "Open that Project" })).toHaveAttribute(
      "href",
      "/projects/7",
    );
    expect(
      within(dialog).getByText("Another Project already uses this Project Code and NickName"),
    ).toBeInTheDocument();
    expect(patch.body).toBeUndefined();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("links to the project already using the code with a new NickName", async () => {
    server.use(
      http.patch(`${API}/projects/1`, () =>
        HttpResponse.json(
          {
            code: "RULE_VIOLATION",
            message: "server message",
            fields: [{ field: "code", reason: "IN_USE", detail: "8" }],
          },
          { status: 409 },
        ),
      ),
    );
    const { onChanged } = show();
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.clear(within(dialog).getByLabelText("Project NickName"));
    await userEvent.type(within(dialog).getByLabelText("Project NickName"), "Beta");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByRole("link", { name: "Open that Project" })).toHaveAttribute(
      "href",
      "/projects/8",
    );
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("closes the project", async () => {
    const seen = capture("patch", "/projects/1");
    show();
    await userEvent.click(screen.getByRole("button", { name: "Project menu" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Mark as closed" }));
    await waitFor(() => expect(seen.body).toEqual({ status: "CLOSED" }));
  });

  it("deletes after confirmation", async () => {
    server.use(http.delete(`${API}/projects/1`, () => new HttpResponse(null, { status: 204 })));
    const { onDeleted } = show();
    await userEvent.click(screen.getByRole("button", { name: "Project menu" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete Project" }));
    await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
  });

  it("tells how many Registrations the delete removes", async () => {
    show(CARD, vi.fn(), vi.fn(), 3);
    await userEvent.click(screen.getByRole("button", { name: "Project menu" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete Project" }));
    expect(
      await screen.findByText(
        "Its Revisions, related teams and team aliases are deleted too. 3 added Systems and their values are deleted too. This can't be undone.",
      ),
    ).toBeInTheDocument();
  });

  it("names no Registrations when the Project has none", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: "Project menu" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete Project" }));
    expect(
      await screen.findByText("Its Revisions, related teams and team aliases are deleted too."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/added System/)).toBeNull();
  });
});
