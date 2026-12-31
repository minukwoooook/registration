import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type React from "react";
import { describe, expect, it, vi } from "vitest";
import type { InputDef } from "../api/types";
import { InputRenderer } from "./InputRenderer";

const base = { required: false, attrs: [], options: [] };

/** Opens a Button's [Look up] dialog, ticks the labels and confirms with [Select]. */
async function pickInDialog(label: string, ticks: string[]) {
  await userEvent.click(screen.getByRole("button", { name: `Look up ${label}` }));
  const dialog = await screen.findByRole("dialog", { name: label });
  for (const t of ticks) await userEvent.click(within(dialog).getByLabelText(t));
  await waitFor(
    async () => {
      await userEvent.click(within(dialog).getByRole("button", { name: "Select" }));
    },
    { timeout: 5000 },
  );
}

describe("InputRenderer (preview)", () => {
  it("renders a Text input with its label, required mark and help", () => {
    const input: InputDef = {
      ...base,
      inputKey: "jira_key",
      type: "TEXT",
      label: "Jira Project Key",
      description: "대문자-대문자",
      required: true,
      attrs: [
        { key: "default_source", values: ["STATIC"] },
        { key: "default_value", values: ["ABC-D"] },
      ],
    };
    render(<InputRenderer input={input} />);
    expect(screen.getByLabelText(/Jira Project Key/)).toHaveValue("ABC-D");
    expect(screen.getByText("*")).toBeInTheDocument();
    expect(screen.getByText("대문자-대문자")).toBeInTheDocument();
    expect(screen.getByText("Default")).toBeInTheDocument();
  });

  it("renders a static Dropdown with its default selected", () => {
    const input: InputDef = {
      ...base,
      inputKey: "pd",
      type: "DROPDOWN",
      label: "Power Domain",
      attrs: [
        { key: "option_source", values: ["STATIC"] },
        { key: "default_source", values: ["STATIC"] },
        { key: "default_value", values: ["PD_MAIN"] },
      ],
      options: [
        { value: "PD_MAIN", label: "Main" },
        { value: "PD_AUX", label: "Aux" },
      ],
    };
    render(<InputRenderer input={input} />);
    expect(screen.getByText("Main")).toBeInTheDocument();
  });

  it("opens a static Dropdown in the preview and lets you try a pick", async () => {
    const input: InputDef = {
      ...base,
      inputKey: "pd",
      type: "DROPDOWN",
      label: "Power Domain",
      attrs: [{ key: "option_source", values: ["STATIC"] }],
      options: [
        { value: "a", label: "Alpha" },
        { value: "b", label: "Beta" },
        { value: "c", label: "Gamma" },
      ],
    };
    render(<InputRenderer input={input} />);
    await userEvent.click(screen.getByLabelText(/Power Domain/));
    for (const label of ["Alpha", "Beta", "Gamma"])
      expect(await screen.findByTitle(label)).toBeInTheDocument();
    await userEvent.click(screen.getByTitle("Beta"));
    const field = screen.getByLabelText(/Power Domain/).closest(".ant-select")!;
    expect(field).toHaveTextContent("Beta");
  });

  it("lets you try several picks on a static multi Button in the preview", async () => {
    const input: InputDef = {
      ...base,
      inputKey: "mods",
      type: "BUTTON",
      label: "담당 모듈",
      attrs: [
        { key: "option_source", values: ["STATIC"] },
        { key: "multi_yn", values: ["Y"] },
      ],
      options: [
        { value: "m1", label: "Mod 1" },
        { value: "m2", label: "Mod 2" },
      ],
    };
    render(<InputRenderer input={input} />);
    await pickInDialog("담당 모듈", ["Mod 1", "Mod 2"]);
    await userEvent.click(screen.getByRole("button", { name: "Look up 담당 모듈" }));
    const dialog = await screen.findByRole("dialog", { name: "담당 모듈" });
    expect(within(dialog).getByLabelText("Mod 1")).toBeChecked();
    expect(within(dialog).getByLabelText("Mod 2")).toBeChecked();
  });

  it("holds back query options in the preview with the given reason (P9zv)", () => {
    const input: InputDef = {
      ...base,
      inputKey: "mods",
      type: "BUTTON",
      label: "담당 모듈",
      attrs: [
        { key: "option_source", values: ["QUERY"] },
        { key: "multi_yn", values: ["Y"] },
      ],
    };
    render(<InputRenderer input={input} unavailable="샘플 Project를 고르면 조회합니다" />);
    expect(screen.getByRole("button", { name: /Choose from list/ })).toBeDisabled();
    expect(screen.getByText(/multiple/)).toBeInTheDocument();
    expect(screen.getByText(/query results/)).toBeInTheDocument();
    expect(screen.getByText("샘플 Project를 고르면 조회합니다")).toBeInTheDocument();
  });

  it("edits a Text value", async () => {
    const onChange = vi.fn();
    const input: InputDef = { ...base, inputKey: "jira_key", type: "TEXT", label: "Jira Key" };
    render(<InputRenderer input={input} values={["AB"]} onChange={onChange} />);
    await userEvent.type(screen.getByLabelText(/Jira Key/), "C");
    expect(onChange).toHaveBeenLastCalledWith(["ABC"]);
  });

  it("picks static options, several for a multi Button", async () => {
    const onChange = vi.fn();
    const input: InputDef = {
      ...base,
      inputKey: "mods",
      type: "BUTTON",
      label: "담당 모듈",
      attrs: [
        { key: "option_source", values: ["STATIC"] },
        { key: "multi_yn", values: ["Y"] },
      ],
      options: [
        { value: "m1", label: "Mod 1" },
        { value: "m2", label: "Mod 2" },
      ],
    };
    render(<InputRenderer input={input} values={["m1"]} onChange={onChange} />);
    // A static Button is a [Look up] button too, its values seen in the dialog only.
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    const lookUp = screen.getByRole("button", { name: "Look up 담당 모듈" });
    expect(lookUp.closest(".ant-space")).not.toHaveTextContent("Mod 1");
    await pickInDialog("담당 모듈", ["Mod 2"]);
    expect(onChange).toHaveBeenLastCalledWith(["m1", "m2"]);
  });

  it("keeps a static multi Button in the option order, not the pick order", async () => {
    const onChange = vi.fn();
    const input: InputDef = {
      ...base,
      inputKey: "mods",
      type: "BUTTON",
      label: "담당 모듈",
      attrs: [
        { key: "option_source", values: ["STATIC"] },
        { key: "multi_yn", values: ["Y"] },
      ],
      options: [
        { value: "m1", label: "Mod 1" },
        { value: "m2", label: "Mod 2" },
        { value: "m3", label: "Mod 3" },
      ],
    };
    render(<InputRenderer input={input} values={["m3"]} onChange={onChange} />);
    await pickInDialog("담당 모듈", ["Mod 1"]);
    expect(onChange).toHaveBeenLastCalledWith(["m1", "m3"]);
  });

  it("ticks a Checkbox as Y and clears it", async () => {
    const onChange = vi.fn();
    const input: InputDef = { ...base, inputKey: "ok", type: "CHECKBOX", label: "확인" };
    render(<InputRenderer input={input} values={[]} onChange={onChange} />);
    await userEvent.click(screen.getByRole("checkbox", { name: "확인" }));
    expect(onChange).toHaveBeenLastCalledWith(["Y"]);
  });

  it("shows the source and what is missing", () => {
    const input: InputDef = { ...base, inputKey: "a", type: "TEXT", label: "A", required: true };
    const { rerender } = render(
      <InputRenderer input={input} values={["x"]} source="DEFAULT" onChange={() => {}} />,
    );
    expect(screen.getByText("Default")).toBeInTheDocument();
    rerender(<InputRenderer input={input} values={[]} missing onChange={() => {}} />);
    const field = screen.getByLabelText(/A/);
    expect(field).toHaveAttribute("placeholder", "Required");
    expect(field.closest(".ant-input-status-warning, .ant-input")).toHaveClass(
      "ant-input-status-warning",
    );
  });

  it("shows the saved value of a query Dropdown and loads its list when opened", async () => {
    const input: InputDef = {
      ...base,
      inputKey: "dd",
      type: "DROPDOWN",
      label: "DD",
      attrs: [{ key: "option_source", values: ["QUERY"] }],
    };
    const loadOptions = vi.fn(async () => [{ value: "saved", label: "Saved one" }]);
    render(
      <InputRenderer
        input={input}
        values={["saved"]}
        onChange={() => {}}
        loadOptions={loadOptions}
      />,
    );
    const field = screen.getByLabelText(/DD/).closest(".ant-select")!;
    expect(field).toHaveTextContent("saved");
    await userEvent.click(screen.getByLabelText(/DD/));
    expect(loadOptions).toHaveBeenCalledOnce();
    await waitFor(() => expect(field).toHaveTextContent("Saved one")); // the label, once loaded
  });

  it("says a query Input waits for the Inputs it reads", () => {
    const input: InputDef = {
      ...base,
      inputKey: "dd",
      type: "DROPDOWN",
      label: "DD",
      attrs: [{ key: "option_source", values: ["QUERY"] }],
    };
    render(<InputRenderer input={input} values={[]} onChange={() => {}} blockedBy={["Jira"]} />);
    expect(screen.getByText("Enter Jira first")).toBeInTheDocument();
  });

  it("renders a Checkbox and notes its Action", () => {
    const input: InputDef = {
      ...base,
      inputKey: "perm_ok",
      type: "CHECKBOX",
      label: "권한 확인",
      attrs: [{ key: "action_type", values: ["SQL"] }],
    };
    render(<InputRenderer input={input} />);
    expect(screen.getByRole("checkbox", { name: "권한 확인" })).toBeInTheDocument();
    expect(screen.getByText(/Ticking this runs a check/)).toBeInTheDocument();
  });
});

describe("InputRenderer (Link / Prefill)", () => {
  const linked: InputDef = {
    ...base,
    inputKey: "result_path",
    type: "TEXT",
    label: "결과 경로",
    required: true,
    reuse: { mode: "LINK", systemCode: "DVFS", systemName: "DVFS", inputKey: "out_path" },
  };

  it("shows a Link value read-only with where it comes from", async () => {
    const onChange = vi.fn();
    render(<InputRenderer input={linked} values={["/a/out"]} source="LINK" onChange={onChange} />);
    const box = screen.getByLabelText(/결과 경로/);
    expect(box).toHaveValue("/a/out");
    expect(box).toHaveAttribute("readonly");
    await userEvent.type(box, "x");
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("Linked from DVFS · read-only")).toBeInTheDocument();
  });

  it("says why a Link has no value: the predecessor, not the PM", () => {
    const { rerender } = render(
      <InputRenderer input={linked} values={[]} onChange={() => {}} linkIssue="PRED_EMPTY" />,
    );
    expect(
      screen.getByText("Predecessor value missing · Fill it in the predecessor System"),
    ).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Required")).not.toBeInTheDocument();
    rerender(
      <InputRenderer
        input={linked}
        values={["/a/out"]}
        onChange={() => {}}
        linkIssue="PRED_DEACTIVATED"
      />,
    );
    expect(screen.getByText("Predecessor deactivated · Link broken")).toBeInTheDocument();
  });

  it("leaves a Prefill value editable", async () => {
    const prefill = { ...linked, reuse: { ...linked.reuse!, mode: "PREFILL" as const } };
    const onChange = vi.fn();
    render(<InputRenderer input={prefill} values={["/a"]} source="PREFILL" onChange={onChange} />);
    expect(screen.queryByText(/Linked from/)).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/결과 경로/), "b");
    expect(onChange).toHaveBeenCalledWith(["/ab"]);
  });
});

// spec.md → 입력 폼 → 목록에서 고르는 칸 (P9zzh)
describe("InputRenderer (fetched lists)", () => {
  const api: InputDef = {
    ...base,
    inputKey: "proj",
    type: "DROPDOWN",
    label: "Project",
    attrs: [
      { key: "option_source", values: ["API"] },
      { key: "option_api_key", values: ["jira_projects"] },
    ],
  };
  const open = () => userEvent.click(screen.getByLabelText(/Project/));
  const titles = () =>
    [...document.querySelectorAll(".ant-select-item-option")].map((o) => o.getAttribute("title"));
  /** A request that answers when told to. */
  const deferred = () => {
    let resolve!: (v: { value: string; label: string }[]) => void;
    let reject!: (e: Error) => void;
    const promise = new Promise<{ value: string; label: string }[]>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };

  it("loads an option API list when opened, like a query list", async () => {
    const loadOptions = vi.fn(async () => [{ value: "ABC", label: "ABC - Alpha" }]);
    render(<InputRenderer input={api} values={[]} onChange={() => {}} loadOptions={loadOptions} />);
    await open();
    expect(await screen.findByTitle("ABC - Alpha")).toBeInTheDocument();
    expect(loadOptions).toHaveBeenCalledOnce();
  });

  it("narrows a Dropdown to the labels that contain the typed text, ignoring case", async () => {
    const loadOptions = vi.fn(async () => [
      { value: "ABC", label: "ABC - Alpha" },
      { value: "XAB", label: "XAB - Xylo" },
      { value: "QQQ", label: "QQQ - Quiet" },
    ]);
    render(<InputRenderer input={api} values={[]} onChange={() => {}} loadOptions={loadOptions} />);
    await open();
    await screen.findByTitle("QQQ - Quiet");
    await userEvent.type(screen.getByLabelText(/Project/), "ab");
    await waitFor(() => expect(titles()).toEqual(["ABC - Alpha", "XAB - Xylo"]));
  });

  it("narrows a static Dropdown too", async () => {
    const input: InputDef = {
      ...base,
      inputKey: "pd",
      type: "DROPDOWN",
      label: "Power",
      attrs: [{ key: "option_source", values: ["STATIC"] }],
      options: [
        { value: "a", label: "Main" },
        { value: "b", label: "Aux" },
      ],
    };
    render(<InputRenderer input={input} values={[]} onChange={() => {}} />);
    await userEvent.type(screen.getByLabelText(/Power/), "AU");
    await waitFor(() => expect(titles()).toEqual(["Aux"]));
  });

  /** The field beside a button: clicking it closes the list, so opening fetches again. */
  const withAway = (field: React.ReactNode) => (
    <>
      {field}
      <button type="button">away</button>
    </>
  );
  const away = () => userEvent.click(screen.getByRole("button", { name: "away" }));

  it("keeps the list of the latest request when an earlier one answers late", async () => {
    const first = deferred();
    const second = deferred();
    const loadOptions = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const field = (key: string) =>
      withAway(
        <InputRenderer
          input={api}
          values={[]}
          onChange={() => {}}
          loadOptions={loadOptions}
          optionsKey={key}
        />,
      );
    const { rerender } = render(field("A"));
    await open(); // asked with Jira A
    await away();
    rerender(field("B"));
    await open(); // asked with Jira B
    expect(loadOptions).toHaveBeenCalledTimes(2);
    second.resolve([{ value: "B1", label: "From B" }]);
    expect(await screen.findByTitle("From B")).toBeInTheDocument();
    first.resolve([{ value: "A1", label: "From A" }]);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTitle("From A")).not.toBeInTheDocument();
    expect(screen.getByTitle("From B")).toBeInTheDocument();
  });

  it("drops the list when a referenced value changes, but keeps the chosen value", async () => {
    const loadOptions = vi.fn(async () => [{ value: "ABC", label: "ABC - Alpha" }]);
    const field = (key: string) =>
      withAway(
        <InputRenderer
          input={api}
          values={["ABC"]}
          onChange={() => {}}
          loadOptions={loadOptions}
          optionsKey={key}
        />,
      );
    const { rerender } = render(field("A"));
    await open();
    expect((await screen.findAllByTitle("ABC - Alpha")).length).toBeGreaterThan(0);
    await away();
    rerender(field("B"));
    const select = screen.getByLabelText(/Project/).closest(".ant-select")!;
    await waitFor(() => expect(select).not.toHaveTextContent("Alpha"));
    expect(select).toHaveTextContent("ABC"); // the chosen value stays, without the old label
  });

  it("does not open a Button's list that was asked for before a referenced value changed", async () => {
    const button: InputDef = {
      ...api,
      inputKey: "types",
      type: "BUTTON",
      label: "Issue Types",
      attrs: [...api.attrs, { key: "multi_yn", values: ["Y"] }],
    };
    const first = deferred();
    const loadOptions = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce([{ value: "Task", label: "Task" }]);
    const field = (key: string) => (
      <InputRenderer
        input={button}
        values={[]}
        onChange={() => {}}
        loadOptions={loadOptions}
        optionsKey={key}
      />
    );
    const { rerender } = render(field("ABC"));
    const lookUp = () =>
      userEvent.click(screen.getByRole("button", { name: "Look up Issue Types" }));
    await lookUp(); // asked for Project ABC
    rerender(field("XYZ")); // the Project changes while it loads
    first.resolve([{ value: "Defect", label: "Defect" }]);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await lookUp(); // asked again, for XYZ
    const dialog = await screen.findByRole("dialog", { name: "Issue Types" });
    expect(within(dialog).getByLabelText("Task")).toBeInTheDocument();
  });

  it("leaves nothing to pick when the list fails, and shows why", async () => {
    const loadOptions = vi
      .fn()
      .mockResolvedValueOnce([{ value: "ABC", label: "ABC - Alpha" }])
      .mockRejectedValueOnce(new Error("Test Jira A could not be reached"));
    render(
      withAway(
        <InputRenderer input={api} values={[]} onChange={() => {}} loadOptions={loadOptions} />,
      ),
    );
    await open();
    await screen.findByTitle("ABC - Alpha");
    await away();
    await open();
    expect(await screen.findByText("Test Jira A could not be reached")).toBeInTheDocument();
    expect(titles()).toEqual([]);
  });
});

describe("InputRenderer (multi-select Dropdown, P9zzi)", () => {
  const multi = { key: "multi_yn", values: ["Y"] };
  const titles = () =>
    [...document.querySelectorAll(".ant-select-item-option")].map((o) => o.getAttribute("title"));
  const staticDd: InputDef = {
    ...base,
    inputKey: "tags",
    type: "DROPDOWN",
    label: "Tags",
    attrs: [{ key: "option_source", values: ["STATIC"] }, multi],
    options: [
      { value: "a", label: "Alpha" },
      { value: "b", label: "Beta" },
      { value: "c", label: "Gamma" },
    ],
  };
  const apiDd: InputDef = {
    ...base,
    inputKey: "types",
    type: "DROPDOWN",
    label: "Issue Types",
    attrs: [
      { key: "option_source", values: ["API"] },
      { key: "option_api_key", values: ["jira_issue_types"] },
      multi,
    ],
  };

  it("picks several static options and keeps them in the option order", async () => {
    const onChange = vi.fn();
    render(<InputRenderer input={staticDd} values={["c"]} onChange={onChange} />);
    await userEvent.click(screen.getByLabelText(/Tags/));
    await userEvent.click(await screen.findByTitle("Alpha"));
    expect(onChange).toHaveBeenLastCalledWith(["a", "c"]);
  });

  it("shows every saved value of a static multi Dropdown", () => {
    render(<InputRenderer input={staticDd} values={["a", "c"]} onChange={() => {}} />);
    const field = screen.getByLabelText(/Tags/).closest(".ant-select")!;
    expect(field).toHaveTextContent("Alpha");
    expect(field).toHaveTextContent("Gamma");
  });

  it("narrows a static multi Dropdown by the typed text", async () => {
    render(<InputRenderer input={staticDd} values={[]} onChange={() => {}} />);
    await userEvent.type(screen.getByLabelText(/Tags/), "MM");
    await waitFor(() => expect(titles()).toEqual(["Gamma"]));
  });

  it("picks several fetched options in the chosen order, narrowing by the typed text", async () => {
    const onChange = vi.fn();
    const loadOptions = vi.fn(async () => [
      { value: "Bug", label: "Bug" },
      { value: "Drop", label: "Drop" },
      { value: "Defect", label: "Defect" },
    ]);
    const { rerender } = render(
      <InputRenderer input={apiDd} values={[]} onChange={onChange} loadOptions={loadOptions} />,
    );
    await userEvent.click(screen.getByLabelText(/Issue Types/));
    await userEvent.type(screen.getByLabelText(/Issue Types/), "dr");
    await waitFor(() => expect(titles()).toEqual(["Drop"]));
    await userEvent.click(screen.getByTitle("Drop"));
    expect(onChange).toHaveBeenLastCalledWith(["Drop"]);
    rerender(
      <InputRenderer
        input={apiDd}
        values={["Drop"]}
        onChange={onChange}
        loadOptions={loadOptions}
      />,
    );
    await userEvent.type(screen.getByLabelText(/Issue Types/), "bu");
    await userEvent.click(await screen.findByTitle("Bug"));
    expect(onChange).toHaveBeenLastCalledWith(["Drop", "Bug"]); // the chosen order
  });

  it("shows every saved value of a fetched multi Dropdown before its list loads", () => {
    render(
      <InputRenderer
        input={apiDd}
        values={["Drop", "Bug"]}
        onChange={() => {}}
        loadOptions={async () => []}
      />,
    );
    const field = screen.getByLabelText(/Issue Types/).closest(".ant-select")!;
    expect(field).toHaveTextContent("Drop");
    expect(field).toHaveTextContent("Bug");
  });

  it("still takes one value on a single Dropdown", async () => {
    const onChange = vi.fn();
    const single = { ...staticDd, attrs: [{ key: "option_source", values: ["STATIC"] }] };
    render(<InputRenderer input={single} values={["a"]} onChange={onChange} />);
    await userEvent.click(screen.getByLabelText(/Tags/));
    await userEvent.click(await screen.findByTitle("Beta"));
    expect(onChange).toHaveBeenLastCalledWith(["b"]);
  });
});
