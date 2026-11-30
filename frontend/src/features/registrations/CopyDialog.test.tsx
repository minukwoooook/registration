import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import type { CopyPreview, CopySource } from "../../api/types";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { CopyDialog } from "./CopyDialog";

const SOURCES: CopySource[] = [
  {
    registrationId: 40,
    projectDisplayName: "A칩",
    projectCode: "PRJ1",
    revisionName: "EVT1",
    status: "IN_PROGRESS",
    versionNo: 2,
    updatedAt: "2026-09-30T10:00:00",
  },
];

const PREVIEW: CopyPreview = {
  changes: [
    { inputKey: "jira_key", item: null, values: ["DV-A"], current: ["DV-B"] },
    { inputKey: "spec", item: "CPU", values: ["/cpu"], current: [] },
  ],
  itemsAdded: [{ sectionKey: "blk", name: "CPU" }],
  unmatchedItems: [{ sectionKey: "blk", name: "GPU" }],
  skipped: [{ inputKey: "old_key", reason: "NOT_IN_VERSION" }],
};

const LABELS = new Map([
  ["jira_key", "Jira Project Key"],
  ["spec", "Spec"],
]);

function show(preview: CopyPreview = PREVIEW, sources: CopySource[] = SOURCES) {
  let asked: unknown;
  server.use(
    http.get(`${API}/registrations/1/copy-sources`, () => HttpResponse.json(sources)),
    http.post(`${API}/registrations/1/copy-preview`, async ({ request }) => {
      asked = await request.json();
      return HttpResponse.json(preview);
    }),
  );
  const onApply = vi.fn();
  renderAt(<CopyDialog regId={1} labels={LABELS} onCancel={() => {}} onApply={onApply} />);
  return { onApply, asked: () => asked };
}

describe("CopyDialog", () => {
  it("says it takes values from another Project that added the same System", async () => {
    show();
    const dialog = await screen.findByRole("dialog", { name: "Copy from another Project" });
    expect(
      within(dialog).getByText(
        "Copies values from another Project that has this System. Applying fills the form; click [Save] to keep them.",
      ),
    ).toBeInTheDocument();
  });

  it("explains an empty list by the System not being added to another Project", async () => {
    show(PREVIEW, []);
    const dialog = await screen.findByRole("dialog", { name: "Copy from another Project" });
    expect(
      await within(dialog).findByText(
        "No other Project has this System, so there's nothing to copy.",
      ),
    ).toBeInTheDocument();
  });

  it("previews a source and applies it after confirming the overwrite", async () => {
    const { onApply, asked } = show();
    const dialog = await screen.findByRole("dialog", { name: "Copy from another Project" });
    await userEvent.click(
      await within(dialog).findByRole("button", { name: "Preview A칩 / EVT1" }),
    );

    expect(
      await within(dialog).findByText("2 to copy · 1 to overwrite · 1 Items to add"),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("Jira Project Key: DV-B → DV-A")).toBeInTheDocument();
    expect(
      within(dialog).getByText("1 Items not copied (not in the list): GPU"),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("Input not in this version (1): old_key")).toBeInTheDocument();
    expect(asked()).toEqual({ sourceId: 40 });

    await userEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
    // Both dialogs get the same id under test (rc-util), so the confirm is found by its text.
    expect(
      await screen.findByText("1 filled fields will be replaced with the copied values."),
    ).toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Overwrite" }));
    expect(onApply).toHaveBeenCalledWith(PREVIEW);
  });

  it("says which Link and Prefill cells keep the predecessor value", async () => {
    show({
      ...PREVIEW,
      skipped: [
        { inputKey: "jira_key", item: null, reason: "LINK" },
        { inputKey: "spec", item: "CPU", reason: "PREFILL" },
      ],
    });
    const dialog = await screen.findByRole("dialog", { name: "Copy from another Project" });
    await userEvent.click(
      await within(dialog).findByRole("button", { name: "Preview A칩 / EVT1" }),
    );
    expect(
      await within(dialog).findByText(
        "Linked from a predecessor, so not copied (1): Jira Project Key",
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Has a predecessor value, so not copied (1): Spec · CPU"),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText(/Input not in this version/)).not.toBeInTheDocument();
  });

  it("applies without asking when nothing is overwritten", async () => {
    const preview = { ...PREVIEW, changes: [PREVIEW.changes[1]] };
    const { onApply } = show(preview);
    const dialog = await screen.findByRole("dialog", { name: "Copy from another Project" });
    await userEvent.click(
      await within(dialog).findByRole("button", { name: "Preview A칩 / EVT1" }),
    );
    await userEvent.click(await within(dialog).findByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledWith(preview);
  });
});
