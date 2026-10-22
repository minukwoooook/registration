import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PredecessorDialog } from "./PredecessorDialog";

const PREDECESSORS = [
  { key: "13:5", name: "POM", label: "POM (EVT1)" },
  { key: "13:6", name: "POM", label: "POM (EVT2)" },
];
const TARGET = { key: "14", name: "Portal", label: "Portal" };

function open(
  onConfirm = vi.fn(),
  onCancel = vi.fn(),
  unavailable: { name: string; reason: string }[] = [],
) {
  render(
    <PredecessorDialog
      projectName="A칩"
      target={TARGET}
      predecessors={PREDECESSORS}
      unavailable={unavailable}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />,
  );
  return { onConfirm, onCancel };
}

// A newly opened antd dialog can sit in its zoom-appear state under load: retry the click.
const clickButton = (name: string) =>
  waitFor(
    async () => {
      await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name }));
    },
    { timeout: 5000 },
  );

describe("PredecessorDialog", () => {
  it("names the Project in the body and puts the Revision on each line", async () => {
    open();
    const dialog = await screen.findByRole("dialog", { name: "함께 추가할 System을 선택하세요" });
    expect(
      within(dialog).getByText(
        "Portal이 정상적으로 동작하려면 아래 System도 A칩에 추가되어 있어야 합니다.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("checkbox", { name: /^POM \(EVT1\)/ })).toBeChecked();
    expect(within(dialog).getByRole("checkbox", { name: /^POM \(EVT2\)/ })).toBeChecked();
    expect(within(dialog).getByRole("checkbox", { name: /^Portal/ })).toBeDisabled();
  });

  it("confirms with the unchecked steps", async () => {
    const { onConfirm } = open();
    await userEvent.click(await screen.findByRole("checkbox", { name: /^POM \(EVT1\)/ }));
    await clickButton("정보 입력으로 →");
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith(new Set(["13:5"])));
  });

  it("warns with each unchecked name once, and only while something is unchecked", async () => {
    open();
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByText(/정상 동작하지 않을 수 있습니다/)).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /^POM \(EVT1\)/ }));
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /^POM \(EVT2\)/ }));
    expect(
      within(dialog).getByText(
        "POM을 추가하지 않으면 Portal이 정상 동작하지 않을 수 있습니다. 해당 System은 나중에 추가할 수도 있습니다.",
      ),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /^POM \(EVT1\)/ }));
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /^POM \(EVT2\)/ }));
    expect(within(dialog).queryByText(/정상 동작하지 않을 수 있습니다/)).not.toBeInTheDocument();
  });

  it("shows a predecessor that cannot be added as a plain line without a checkbox", async () => {
    open(vi.fn(), vi.fn(), [{ name: "Yotta", reason: "발행된 버전이 없음" }]);
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText("Yotta: 등록할 수 없음 (발행된 버전이 없음)"),
    ).toBeInTheDocument();
    expect(within(dialog).getAllByRole("checkbox")).toHaveLength(3);
  });

  it("cancels without confirming", async () => {
    const { onConfirm, onCancel } = open();
    await screen.findByRole("dialog");
    await clickButton("취소");
    await waitFor(() => expect(onCancel).toHaveBeenCalled());
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
