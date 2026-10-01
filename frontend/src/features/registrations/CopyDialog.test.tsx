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

function show(preview: CopyPreview = PREVIEW) {
  let asked: unknown;
  server.use(
    http.get(`${API}/registrations/1/copy-sources`, () => HttpResponse.json(SOURCES)),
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
  it("previews a source and applies it after confirming the overwrite", async () => {
    const { onApply, asked } = show();
    const dialog = await screen.findByRole("dialog", { name: "다른 등록에서 불러오기" });
    await userEvent.click(
      await within(dialog).findByRole("button", { name: "A칩 / EVT1 미리보기" }),
    );

    expect(
      await within(dialog).findByText("가져올 칸 2 · 덮어쓰는 칸 1 · 추가할 Item 1"),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("Jira Project Key: DV-B → DV-A")).toBeInTheDocument();
    expect(within(dialog).getByText("목록에 없어 가져오지 않는 Item 1개: GPU")).toBeInTheDocument();
    expect(within(dialog).getByText("이 버전에 없는 Input 1개: old_key")).toBeInTheDocument();
    expect(asked()).toEqual({ sourceId: 40 });

    await userEvent.click(within(dialog).getByRole("button", { name: "적용" }));
    // Both dialogs get the same id under test (rc-util), so the confirm is found by its text.
    expect(
      await screen.findByText("입력되어 있는 1칸을 불러온 값으로 바꿉니다."),
    ).toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "덮어쓰기" }));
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
    const dialog = await screen.findByRole("dialog", { name: "다른 등록에서 불러오기" });
    await userEvent.click(
      await within(dialog).findByRole("button", { name: "A칩 / EVT1 미리보기" }),
    );
    expect(
      await within(dialog).findByText("선행에서 연결되어 불러오지 않는 칸 1개: Jira Project Key"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("선행 값이 있어 불러오지 않는 칸 1개: Spec · CPU"),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText(/이 버전에 없는 Input/)).not.toBeInTheDocument();
  });

  it("applies without asking when nothing is overwritten", async () => {
    const preview = { ...PREVIEW, changes: [PREVIEW.changes[1]] };
    const { onApply } = show(preview);
    const dialog = await screen.findByRole("dialog", { name: "다른 등록에서 불러오기" });
    await userEvent.click(
      await within(dialog).findByRole("button", { name: "A칩 / EVT1 미리보기" }),
    );
    await userEvent.click(await within(dialog).findByRole("button", { name: "적용" }));
    expect(onApply).toHaveBeenCalledWith(preview);
  });
});
