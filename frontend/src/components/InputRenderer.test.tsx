import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { InputDef } from "../api/types";
import { InputRenderer } from "./InputRenderer";

const base = { required: false, attrs: [], options: [] };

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
    expect(screen.getByText("기본값")).toBeInTheDocument();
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

  it("says query options are not run in the preview", () => {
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
    render(<InputRenderer input={input} />);
    expect(screen.getByRole("button", { name: /목록에서 선택/ })).toBeInTheDocument();
    expect(screen.getByText(/여러 개 선택/)).toBeInTheDocument();
    expect(screen.getByText(/쿼리 결과/)).toBeInTheDocument();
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
    expect(screen.getByText(/체크하면 확인/)).toBeInTheDocument();
  });
});
