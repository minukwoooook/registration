import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { renderAt } from "../../test/render";
import { SystemGroupInput } from "./SystemGroupInput";

function Harness({ groups }: { groups: string[] }) {
  const [value, setValue] = useState("");
  return (
    <>
      <label htmlFor="grp">System Group</label>
      <SystemGroupInput id="grp" groups={groups} value={value} onChange={setValue} />
      <p>value={value}</p>
    </>
  );
}

const shownOptions = () =>
  Array.from(document.querySelectorAll(".ant-select-item-option")).map((e) => e.textContent);

describe("SystemGroupInput", () => {
  it("offers matching groups, the same name first, and picks one", async () => {
    renderAt(<Harness groups={["Core-Infra", "Infra", "Tools"]} />);
    await userEvent.type(screen.getByLabelText("System Group"), "infra");
    await waitFor(() => expect(shownOptions()).toEqual(["Infra", "Core-Infra"]));
    await userEvent.click(screen.getByTitle("Infra"));
    expect(screen.getByText("value=Infra")).toBeInTheDocument();
    expect(screen.queryByText(/새 그룹|대소문자/)).not.toBeInTheDocument();
  });

  it("says a new name makes a new group", async () => {
    renderAt(<Harness groups={["Infra"]} />);
    await userEvent.type(screen.getByLabelText("System Group"), "Network");
    expect(screen.getByText("새 그룹으로 저장됩니다")).toBeInTheDocument();
  });

  it("warns when only the case differs from an existing group", async () => {
    renderAt(<Harness groups={["Infra"]} />);
    await userEvent.type(screen.getByLabelText("System Group"), "infra");
    expect(screen.getByText("대소문자만 다른 기존 그룹 'Infra'이 있습니다")).toBeInTheDocument();
  });
});
