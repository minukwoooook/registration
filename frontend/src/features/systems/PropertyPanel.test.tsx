import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { InputTypeAttrDef, Scope } from "../../api/types";
import { ADMIN_ME, API, meHandler } from "../../test/render";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { server } from "../../mocks/server";
import { PropertyPanel, type LinkSource } from "./PropertyPanel";
import {
  addInput,
  fromDefinition,
  getAttr as getAttrOf,
  type EInput,
  type ESection,
} from "./definitionModel";

const d = (
  inputType: string,
  attrKey: string,
  label: string,
  valueKind: string,
  sortOrder: number,
) =>
  ({
    inputType,
    attrKey,
    label,
    valueKind,
    required: false,
    multi: false,
    sortOrder,
  }) as InputTypeAttrDef;

const DEFS = [
  d("TEXT", "regex", "입력값 형식 검사", "TEXT", 1),
  d("TEXT", "default_source", "기본값 출처", "CODE", 10),
  d("DROPDOWN", "option_source", "옵션 출처", "CODE", 1),
  d("DROPDOWN", "option_query_id", "옵션 쿼리", "QUERY_REF", 2),
  d("DROPDOWN", "default_source", "기본값 출처", "CODE", 10),
  d("BUTTON", "option_source", "옵션 출처", "CODE", 1),
  d("BUTTON", "option_query_id", "옵션 쿼리", "QUERY_REF", 2),
  d("BUTTON", "multi_yn", "다중 선택", "YN", 3),
  d("BUTTON", "default_source", "기본값 출처", "CODE", 10),
  { ...d("BUTTON", "default_value", "기본값", "TEXT", 11), multi: true },
  d("DROPDOWN", "default_value", "기본값", "TEXT", 11),
  d("CHECKBOX", "action_type", "Action 방식", "CODE", 1),
  d("CHECKBOX", "action_query_id", "Action 쿼리", "QUERY_REF", 2),
  d("CHECKBOX", "action_key", "플러그인", "TEXT", 3),
];
const CODES = {
  ACTION_TYPE: [
    { code: "SQL", name: "SQL" },
    { code: "PLUGIN", name: "플러그인" },
  ],
  OPTION_SOURCE: [
    { code: "STATIC", name: "정적 목록" },
    { code: "QUERY", name: "쿼리" },
  ],
  DEFAULT_SOURCE: [
    { code: "NONE", name: "없음" },
    { code: "STATIC", name: "고정 값" },
    { code: "QUERY", name: "쿼리" },
  ],
  INPUT_TYPE: [
    { code: "TEXT", name: "Text" },
    { code: "DROPDOWN", name: "Dropdown" },
    { code: "BUTTON", name: "Button" },
    { code: "CHECKBOX", name: "Checkbox" },
  ],
};

/** Unfolds the detail areas with these titles (P9zk); an area that is not drawn is skipped. */
async function openArea(...titles: string[]) {
  for (const title of titles) {
    const header = [...document.querySelectorAll<HTMLElement>(".ant-collapse-header")].find((h) =>
      h.textContent?.startsWith(title),
    );
    if (header && header.getAttribute("aria-expanded") !== "true") await userEvent.click(header);
  }
}

const saved = fromDefinition({
  sections: [
    {
      sectionKey: "common",
      name: "공통",
      subcatType: null,
      minItems: 0,
      inputs: [
        { inputKey: "a", type: "TEXT", label: "A", required: false, attrs: [], options: [] },
      ],
    },
  ],
});

function InputHarness({
  start,
  mode = "edit" as const,
  onChange = vi.fn(),
  linkSources,
  templateInputs,
  scope = "P",
  defs = DEFS,
  codes = CODES,
}: {
  start: EInput;
  mode?: "edit" | "display" | "readonly";
  onChange?: (i: EInput) => void;
  linkSources?: LinkSource[];
  templateInputs?: { inputKey: string; label: string; jiraList?: boolean }[];
  scope?: Scope;
  defs?: InputTypeAttrDef[];
  codes?: typeof CODES;
}) {
  const [input, setInput] = useState(start);
  return (
    <QueryClientProvider client={new QueryClient()}>
      <PropertyPanel
        scope={scope}
        input={input}
        linkSources={linkSources}
        templateInputs={templateInputs}
        attrDefs={defs}
        codes={codes}
        subcatTypes={[]}
        querySqlById={{ 88: "SELECT 'x' VALUE, 'x' LABEL FROM DUAL" }}
        mode={mode}
        onSectionChange={() => {}}
        onInputChange={(i) => {
          setInput(i);
          onChange(i);
        }}
      />
    </QueryClientProvider>
  );
}

describe("PropertyPanel", () => {
  // Query editors show :user_id as the signed-in ADMIN.
  beforeEach(() => server.use(meHandler(ADMIN_ME)));

  it("locks key and type of a saved input", async () => {
    render(<InputHarness start={saved[0].inputs[0]} />);
    await openArea("위치와 Input Key");
    expect(screen.getByLabelText("Input Key")).toBeDisabled();
    expect(screen.getByLabelText("타입")).toBeDisabled();
    expect(screen.getByLabelText("Input 이름")).toBeEnabled();
  });

  it("lets a new input change key and type", async () => {
    const s = addInput(saved, saved[0].uid, { inputKey: "b", type: "TEXT", label: "B" });
    render(<InputHarness start={s[0].inputs[1]} />);
    await openArea("위치와 Input Key");
    expect(screen.getByLabelText("Input Key")).toBeEnabled();
    expect(screen.getByLabelText("타입")).toBeEnabled();
  });

  it("tells what the input key is used for", async () => {
    render(<InputHarness start={saved[0].inputs[0]} />);
    await openArea("위치와 Input Key");
    expect(screen.getByText(":in_a")).toBeInTheDocument();
  });

  it("edits label, required and a text attribute", async () => {
    const onChange = vi.fn();
    render(<InputHarness start={saved[0].inputs[0]} onChange={onChange} />);
    await openArea("입력 검증");
    await userEvent.clear(screen.getByLabelText("Input 이름"));
    await userEvent.type(screen.getByLabelText("Input 이름"), "Jira");
    await userEvent.click(screen.getByRole("switch", { name: "필수 입력" }));
    await userEvent.type(screen.getByLabelText("입력값 형식 검사"), "^x$");
    const last = onChange.mock.calls.at(-1)![0] as EInput;
    expect(last.label).toBe("Jira");
    expect(last.required).toBe(true);
    expect(last.attrs).toEqual([{ key: "regex", values: ["^x$"] }]);
  });

  it("shows the static option editor once the source is STATIC", async () => {
    const onChange = vi.fn();
    const s = addInput(saved, saved[0].uid, { inputKey: "dd", type: "DROPDOWN", label: "DD" });
    render(<InputHarness start={s[0].inputs[1]} onChange={onChange} />);
    expect(screen.queryByRole("button", { name: "선택지 추가" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByText("정적 목록"));
    await userEvent.click(screen.getByRole("button", { name: "선택지 추가" }));
    await userEvent.type(screen.getByLabelText("선택지 1 저장 값"), "A");
    await userEvent.type(screen.getByLabelText("선택지 1 표시 이름"), "에이");
    const last = onChange.mock.calls.at(-1)![0] as EInput;
    expect(last.attrs).toEqual([{ key: "option_source", values: ["STATIC"] }]);
    expect(last.options).toEqual([{ value: "A", label: "에이" }]);
  });

  it("puts static options, like the option query, right under the option source", async () => {
    const s = addInput(saved, saved[0].uid, { inputKey: "bt", type: "BUTTON", label: "BT" });
    const at = async (source: string) => {
      cleanup();
      render(
        <InputHarness
          start={{ ...s[0].inputs[1], attrs: [{ key: "option_source", values: [source] }] }}
        />,
      );
      await openArea("기본값");
      return [
        screen.getByRole("radio", { name: "정적 목록" }),
        source === "STATIC"
          ? screen.getByRole("button", { name: "선택지 추가" })
          : screen.getByRole("button", { name: "조회 쿼리 작성" }),
        screen.getByLabelText("다중 선택"),
        screen.getByLabelText("기본값 출처"),
      ];
    };
    for (const source of ["STATIC", "QUERY"]) {
      const els = await at(source);
      for (let i = 1; i < els.length; i++)
        expect(
          els[i - 1].compareDocumentPosition(els[i]) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
    }
  });

  describe("static options (P9zu)", () => {
    const opt = (value: string) => ({ value, label: value });
    const button = (attrs: { key: string; values: string[] }[], ...values: string[]): EInput => {
      const s = addInput(saved, saved[0].uid, { inputKey: "bt", type: "BUTTON", label: "BT" });
      return {
        ...s[0].inputs[1],
        attrs: [{ key: "option_source", values: ["STATIC"] }, ...attrs],
        options: values.map(opt),
      };
    };
    const MULTI = { key: "multi_yn", values: ["Y"] };
    const STATIC_DEFAULT = { key: "default_source", values: ["STATIC"] };
    const last = (onChange: ReturnType<typeof vi.fn>) => onChange.mock.calls.at(-1)![0] as EInput;

    it("deletes an option with its × icon", async () => {
      const onChange = vi.fn();
      render(<InputHarness start={button([], "A", "B")} onChange={onChange} />);
      await userEvent.click(screen.getByRole("button", { name: "선택지 1 삭제" }));
      expect(last(onChange).options).toEqual([opt("B")]);
      expect(screen.queryByRole("button", { name: "빼기" })).not.toBeInTheDocument();
    });

    it("moves an option with the keyboard on its handle, and the fixed defaults follow", async () => {
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
        this: HTMLElement,
      ) {
        const rows = [...document.querySelectorAll("[data-option-row]")];
        const at = Math.max(0, rows.indexOf(this.closest("[data-option-row]") ?? this));
        return {
          top: at * 40,
          bottom: at * 40 + 32,
          left: 0,
          right: 300,
          width: 300,
          height: 32,
          x: 0,
          y: at * 40,
          toJSON() {},
        };
      });
      const onChange = vi.fn();
      const start = button(
        [MULTI, STATIC_DEFAULT, { key: "default_value", values: ["A", "B"] }],
        "A",
        "B",
        "C",
      );
      render(<InputHarness start={start} onChange={onChange} />);
      screen.getByRole("button", { name: "선택지 1 이동" }).focus();
      await userEvent.keyboard(" ");
      await userEvent.keyboard("{ArrowDown}");
      await userEvent.keyboard(" ");
      await waitFor(() => expect(last(onChange).options).toEqual(["B", "A", "C"].map(opt)));
      expect(getAttrOf(last(onChange), "default_value")).toEqual(["B", "A"]);
      vi.restoreAllMocks();
    });

    it("drops a default that leaves the options", async () => {
      const onChange = vi.fn();
      const start = button(
        [MULTI, STATIC_DEFAULT, { key: "default_value", values: ["A", "B"] }],
        "A",
        "B",
      );
      render(<InputHarness start={start} onChange={onChange} />);
      await userEvent.click(screen.getByRole("button", { name: "선택지 1 삭제" }));
      expect(getAttrOf(last(onChange), "default_value")).toEqual(["B"]);
      await userEvent.type(screen.getByLabelText("선택지 1 저장 값"), "X");
      expect(getAttrOf(last(onChange), "default_value")).toEqual([]);
    });

    it("picks a fixed default from the options, in the option order", async () => {
      const onChange = vi.fn();
      render(
        <InputHarness start={button([MULTI, STATIC_DEFAULT], "A", "B", "C")} onChange={onChange} />,
      );
      await openArea("기본값");
      await userEvent.click(screen.getByLabelText("기본값"));
      await userEvent.click(await screen.findByTitle("C"));
      await userEvent.click(await screen.findByTitle("A"));
      expect(getAttrOf(last(onChange), "default_value")).toEqual(["A", "C"]);
    });

    it("picks one fixed default for a Dropdown", async () => {
      const onChange = vi.fn();
      const s = addInput(saved, saved[0].uid, { inputKey: "dd", type: "DROPDOWN", label: "DD" });
      const start: EInput = {
        ...s[0].inputs[1],
        attrs: [{ key: "option_source", values: ["STATIC"] }, STATIC_DEFAULT],
        options: [opt("A"), opt("B")],
      };
      render(<InputHarness start={start} onChange={onChange} />);
      await openArea("기본값");
      await userEvent.click(screen.getByLabelText("기본값"));
      await userEvent.click(await screen.findByTitle("B"));
      expect(getAttrOf(last(onChange), "default_value")).toEqual(["B"]);
    });

    it("picks several fixed defaults for a multi-select Dropdown, in the option order (P9zzi)", async () => {
      const onChange = vi.fn();
      const s = addInput(saved, saved[0].uid, { inputKey: "dd", type: "DROPDOWN", label: "DD" });
      const start: EInput = {
        ...s[0].inputs[1],
        attrs: [{ key: "option_source", values: ["STATIC"] }, MULTI, STATIC_DEFAULT],
        options: [opt("A"), opt("B"), opt("C")],
      };
      const defs = [...DEFS, d("DROPDOWN", "multi_yn", "여러 개 선택 허용", "YN", 3)];
      render(<InputHarness start={start} onChange={onChange} defs={defs} />);
      expect(screen.getByLabelText("여러 개 선택 허용")).toBeChecked();
      await openArea("기본값");
      await userEvent.click(screen.getByLabelText("기본값"));
      await userEvent.click(await screen.findByTitle("C"));
      await userEvent.click(await screen.findByTitle("A"));
      expect(getAttrOf(last(onChange), "default_value")).toEqual(["A", "C"]);
    });

    it("keeps one fixed default for a single Dropdown with no option source yet (P9zzi)", async () => {
      // V028 lets a Dropdown's default_value hold several values; only a multi-select one may.
      const onChange = vi.fn();
      const s = addInput(saved, saved[0].uid, { inputKey: "dd", type: "DROPDOWN", label: "DD" });
      const start: EInput = { ...s[0].inputs[1], attrs: [STATIC_DEFAULT] };
      const defs = DEFS.map((x) =>
        x.inputType === "DROPDOWN" && x.attrKey === "default_value" ? { ...x, multi: true } : x,
      );
      render(<InputHarness start={start} onChange={onChange} defs={defs} />);
      await openArea("기본값");
      await userEvent.type(screen.getByLabelText("기본값"), "x");
      expect(getAttrOf(last(onChange), "default_value")).toEqual(["x"]);
      await userEvent.type(screen.getByLabelText("기본값"), "y");
      expect(getAttrOf(last(onChange), "default_value")).toEqual(["xy"]);
    });

    // The default source follows the option source (spec.md → 값의 출처와 기본값).
    const sourcesOffered = async () => {
      await userEvent.click(screen.getByLabelText("기본값 출처"));
      await screen.findAllByRole("option");
      return [...document.querySelectorAll(".ant-select-item-option")].map((e) => e.textContent);
    };

    it("offers 없음 / 정적 목록 for static options and says where the value comes from", async () => {
      render(<InputHarness start={button([], "A")} />);
      await openArea("기본값");
      expect(await sourcesOffered()).toEqual(["없음", "정적 목록"]);
      expect(screen.getByText(/정적 목록은 위 옵션 중 고른 값입니다/)).toBeInTheDocument();
      expect(screen.queryByText(/직접 적은 값/)).not.toBeInTheDocument();
    });

    it("offers 없음 / 쿼리 for query options", async () => {
      const start = { ...button([]), attrs: [{ key: "option_source", values: ["QUERY"] }] };
      render(<InputHarness start={start} />);
      await openArea("기본값");
      expect(await sourcesOffered()).toEqual(["없음", "쿼리"]);
      expect(screen.getByText(/쿼리는 ADMIN Query 결과의 VALUE 컬럼입니다/)).toBeInTheDocument();
      expect(screen.queryByText(/고정 값|직접 적은 값/)).not.toBeInTheDocument();
    });
  });

  it("orders the unfolded fields: link, default, input check, then location and key", async () => {
    render(
      <MemoryRouter>
        <InputHarness start={saved[0].inputs[0]} linkSources={[]} />
      </MemoryRouter>,
    );
    await openArea("선행 연결", "기본값", "입력 검증", "위치와 Input Key");
    const labels = [...document.querySelectorAll(".ant-form-item-label > label")].map(
      (e) => e.textContent,
    );
    expect(labels).toEqual([
      "Input 이름",
      "설명 · Description",
      "선행 연결",
      "기본값 출처",
      "입력값 형식 검사",
      "타입",
      "Input Key",
    ]);
  });

  it("tells that the format check is on the typed value, without saying PM", async () => {
    render(<InputHarness start={saved[0].inputs[0]} />);
    await openArea("입력 검증", "기본값");
    // The full guidance sits in the tooltip of 입력 검증 (P9zw).
    await userEvent.hover(screen.getByRole("img", { name: "입력 검증 안내" }));
    expect(
      await screen.findByText(/^이 칸에 입력한 값을 저장할 때 형식을 검사합니다/),
    ).toBeInTheDocument();
    expect(screen.getByText(/입력할 때 바꿀 수 있고/)).toBeInTheDocument();
    expect(screen.queryByText(/PM/)).not.toBeInTheDocument();
    expect(
      screen.getByText(/\^\[A-Z\]\{3\}-\\d\+\$ → ABC-12 통과, abc-12 막힘/),
    ).toBeInTheDocument();
  });

  it("shows 없음 as the default source until another is chosen, with no clear button", async () => {
    const onChange = vi.fn();
    render(<InputHarness start={saved[0].inputs[0]} onChange={onChange} />);
    await openArea("기본값");
    const item = screen.getByLabelText("기본값 출처").closest(".ant-form-item")!;
    expect(item).toHaveTextContent("없음");
    expect(item.querySelector(".ant-select-clear")).toBeNull();
    await userEvent.click(screen.getByLabelText("기본값 출처"));
    await userEvent.click(await screen.findByTitle("고정 값"));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ attrs: [{ key: "default_source", values: ["STATIC"] }] }),
    );
  });

  it("tells what to enter as the default", async () => {
    const s = addInput(saved, saved[0].uid, { inputKey: "dd", type: "DROPDOWN", label: "DD" });
    render(<InputHarness start={s[0].inputs[1]} />);
    await openArea("기본값");
    expect(
      screen.getByText(/Registration이 만들어질 때 이 칸에 미리 채울 값입니다/),
    ).toBeInTheDocument();
    expect(screen.getByText(/기본값으로 채워진 칸도 채운 것으로 봅니다\.$/)).toBeInTheDocument();
  });

  it("shows a query's first line and edits it in a dialog named for the Input and use", async () => {
    server.use(http.post(`${API}/admin/queries/test`, () => HttpResponse.json({})));
    const onChange = vi.fn();
    const s = addInput(saved, saved[0].uid, { inputKey: "dd", type: "DROPDOWN", label: "DD" });
    const start = {
      ...s[0].inputs[1],
      attrs: [
        { key: "option_source", values: ["QUERY"] },
        { key: "option_query_id", values: ["88"] },
      ],
    };
    render(<InputHarness start={start} onChange={onChange} />);
    expect(screen.getByText("SELECT 'x' VALUE, 'x' LABEL FROM DUAL")).toBeInTheDocument();
    expect(screen.queryByLabelText("SQL")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "조회 쿼리 편집" }));
    const dialog = await screen.findByRole("dialog", { name: "DD · 조회 쿼리" });
    const sql = within(dialog).getByLabelText("SQL");
    expect(sql).toHaveValue("SELECT 'x' VALUE, 'x' LABEL FROM DUAL");
    await userEvent.clear(sql);
    await userEvent.click(sql);
    await userEvent.paste("SELECT 1 VALUE, 1 LABEL FROM DUAL");
    const last = onChange.mock.calls.at(-1)![0] as EInput;
    expect(last.querySql).toEqual({ option_query_id: "SELECT 1 VALUE, 1 LABEL FROM DUAL" });
  });

  it("writes the example when a query source is chosen and lists this Input's binds", async () => {
    const onChange = vi.fn();
    const s = addInput(saved, saved[0].uid, { inputKey: "dd", type: "DROPDOWN", label: "DD" });
    render(
      <InputHarness
        start={s[0].inputs[1]}
        onChange={onChange}
        scope="PR"
        templateInputs={[{ inputKey: "a", label: "A" }]}
      />,
    );
    await userEvent.click(screen.getByLabelText("옵션 출처"));
    await userEvent.click(await screen.findByTitle("쿼리"));
    expect(
      screen.getByText("SELECT <CODE_COLUMN> AS VALUE, <NAME_COLUMN> AS LABEL"),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "조회 쿼리 작성" }));
    expect(await screen.findByLabelText("SQL")).toHaveValue(
      "SELECT <CODE_COLUMN> AS VALUE, <NAME_COLUMN> AS LABEL\nFROM <YOUR_TABLE>\nWHERE PROJECT = :project_code AND REVISION = :revision",
    );
    expect(screen.getByText("쿼리에 사용 가능한 바인드 변수")).toBeInTheDocument();
    expect(screen.getByText(":revision")).toBeInTheDocument();
    expect(screen.getByText(":in_a")).toBeInTheDocument();
    expect(screen.queryByText(":item_name")).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByLabelText("옵션 출처"));
    await userEvent.click(await screen.findByTitle("정적 목록"));
    expect((onChange.mock.calls.at(-1)![0] as EInput).querySql).toEqual({});
  });

  it("only allows display fields on a published version", async () => {
    render(<InputHarness start={saved[0].inputs[0]} mode="display" />);
    await openArea("입력 검증");
    expect(screen.getByLabelText("Input 이름")).toBeEnabled();
    expect(screen.getByLabelText("설명 · Description")).toBeEnabled();
    expect(screen.getByRole("switch", { name: "필수 입력" })).toBeDisabled();
    expect(screen.getByLabelText("입력값 형식 검사")).toBeDisabled();
  });

  it("keeps query SQL read-only on a published version", async () => {
    const start = {
      ...saved[0].inputs[0],
      type: "DROPDOWN" as const,
      attrs: [
        { key: "option_source", values: ["QUERY"] },
        { key: "option_query_id", values: ["88"] },
      ],
    };
    render(<InputHarness start={start} mode="display" />);
    await userEvent.click(screen.getByRole("button", { name: "조회 쿼리 편집" }));
    expect(await screen.findByLabelText("SQL")).toHaveAttribute("readonly");
  });

  it("edits a section: key only while new, min items only for sub categories", () => {
    const section: ESection = { ...saved[0], subcatType: "BLOCK", minItems: 1 };
    const onSectionChange = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PropertyPanel
          scope="P"
          section={section}
          attrDefs={DEFS}
          codes={CODES}
          subcatTypes={[]}
          querySqlById={{}}
          mode="edit"
          onSectionChange={onSectionChange}
          onInputChange={() => {}}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByLabelText("Section Key")).toBeDisabled();
    expect(screen.getByLabelText("최소 Item 수")).toBeEnabled();
  });

  it("only a new User Defined section can change its key; the Item Type never", () => {
    const types = [
      {
        id: 1,
        typeCode: "BLOCK",
        typeName: "Block",
        listQueryId: 5,
        needRevision: true,
        use: true,
        userDefined: false,
      },
      {
        id: 2,
        typeCode: "USER_DEFINED",
        typeName: "User Defined",
        listQueryId: null,
        needRevision: false,
        use: true,
        userDefined: true,
      },
    ];
    const panel = (section: ESection) => (
      <QueryClientProvider client={new QueryClient()}>
        <PropertyPanel
          scope="P"
          section={section}
          attrDefs={DEFS}
          codes={CODES}
          subcatTypes={types}
          querySqlById={{}}
          mode="edit"
          onSectionChange={() => {}}
          onInputChange={() => {}}
        />
      </QueryClientProvider>
    );
    const base = { ...saved[0], isNew: true, minItems: 1 };
    const { rerender } = render(panel({ ...base, sectionKey: "repo", subcatType: "USER_DEFINED" }));
    expect(screen.getByLabelText("Section Key")).toBeEnabled();
    expect(screen.getByLabelText("Item Type")).toBeDisabled();
    expect(screen.getByText("SECTION_KEY = 'repo'")).toBeInTheDocument();
    rerender(panel({ ...base, sectionKey: "block", subcatType: "BLOCK" }));
    expect(screen.getByLabelText("Section Key")).toBeDisabled();
    rerender(panel(saved[0]));
    expect(screen.getByTitle("없음 (Common)")).toBeInTheDocument();
  });

  it("picks a registered plugin and fills the params it declares", async () => {
    server.use(
      http.get(`${API}/admin/action-plugins`, () =>
        HttpResponse.json([
          {
            key: "dev_prefix",
            label: "(로컬) 접두어 확인",
            params: [
              { name: "value", label: "확인할 값", required: true },
              { name: "prefix", label: "접두어", required: false },
            ],
          },
        ]),
      ),
    );
    const s = addInput(saved, saved[0].uid, { inputKey: "ok", type: "CHECKBOX", label: "OK" });
    const start = { ...s[0].inputs[1], attrs: [{ key: "action_type", values: ["PLUGIN"] }] };
    const onChange = vi.fn();
    render(<InputHarness start={start} onChange={onChange} />);
    await userEvent.click(screen.getByLabelText("플러그인"));
    await userEvent.click(await screen.findByTitle("(로컬) 접두어 확인"));
    expect(screen.getByLabelText("확인할 값 *")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("확인할 값 *"), "{{{{in.jira_key}}");
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        attrs: [
          { key: "action_type", values: ["PLUGIN"] },
          { key: "action_key", values: ["dev_prefix"] },
          { key: "action_param.value", values: ["{{in.jira_key}}"] },
        ],
      }),
    );
    expect(screen.getByText(/\[Input 값 넣기\]로 입력된 값을 쓸 수 있습니다/)).toBeInTheDocument();
  });

  it("puts another Input's value into a param from a list", async () => {
    server.use(
      http.get(`${API}/admin/action-plugins`, () =>
        HttpResponse.json([
          {
            key: "jira_project_admin",
            label: "Jira 프로젝트 admin 확인",
            params: [{ name: "project_key", label: "Jira 프로젝트 키", required: true }],
          },
        ]),
      ),
    );
    const s = addInput(saved, saved[0].uid, { inputKey: "ok", type: "CHECKBOX", label: "OK" });
    const start = {
      ...s[0].inputs[1],
      attrs: [
        { key: "action_type", values: ["PLUGIN"] },
        { key: "action_key", values: ["jira_project_admin"] },
      ],
    };
    const onChange = vi.fn();
    render(
      <InputHarness
        start={start}
        onChange={onChange}
        templateInputs={[{ inputKey: "jira_key", label: "Jira 키" }]}
      />,
    );
    await userEvent.type(await screen.findByLabelText("Jira 프로젝트 키 *"), "X-");
    await userEvent.click(screen.getByRole("button", { name: "Jira 프로젝트 키에 Input 값 넣기" }));
    await userEvent.click(await screen.findByText("Jira 키 (jira_key)"));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        attrs: expect.arrayContaining([
          { key: "action_param.project_key", values: ["X-{{in.jira_key}}"] },
        ]),
      }),
    );
    expect(screen.getByLabelText("Jira 프로젝트 키 *")).toHaveValue("X-{{in.jira_key}}");
  });

  it("disables Input 값 넣기 when no Input can be put in", async () => {
    server.use(
      http.get(`${API}/admin/action-plugins`, () =>
        HttpResponse.json([
          {
            key: "jira_project_admin",
            label: "Jira 프로젝트 admin 확인",
            params: [{ name: "project_key", label: "Jira 프로젝트 키", required: true }],
          },
        ]),
      ),
    );
    const s = addInput(saved, saved[0].uid, { inputKey: "ok", type: "CHECKBOX", label: "OK" });
    const start = {
      ...s[0].inputs[1],
      attrs: [
        { key: "action_type", values: ["PLUGIN"] },
        { key: "action_key", values: ["jira_project_admin"] },
      ],
    };
    render(<InputHarness start={start} templateInputs={[]} />);
    expect(
      await screen.findByRole("button", { name: "Jira 프로젝트 키에 Input 값 넣기" }),
    ).toBeDisabled();
  });
});

describe("PropertyPanel · 타입·플러그인 변경 확인 (P9zk)", () => {
  beforeEach(() => server.use(meHandler(ADMIN_ME)));
  // A just-opened antd dialog can still ignore clicks (frontend/CLAUDE.md → Tests).
  const clickLast = (name: string) =>
    waitFor(
      async () => {
        await userEvent.click(screen.getAllByRole("button", { name }).at(-1)!);
      },
      { timeout: 5000 },
    );
  const chooseType = async (name: string) => {
    await openArea("위치와 Input Key");
    await userEvent.click(screen.getByLabelText("타입"));
    await userEvent.click(await screen.findByTitle(name));
  };
  const fresh = (patch: Partial<EInput> = {}) => ({
    ...addInput(saved, saved[0].uid, { inputKey: "n", type: "DROPDOWN", label: "N" })[0].inputs[1],
    ...patch,
  });

  it("changes the type of a new Input with nothing set right away", async () => {
    const onChange = vi.fn();
    render(<InputHarness start={fresh()} onChange={onChange} />);
    await chooseType("Text");
    expect(screen.queryByText(/타입을 바꾸면/)).not.toBeInTheDocument();
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ type: "TEXT" }));
  });

  it("asks first when changing the type would drop what was set", async () => {
    const onChange = vi.fn();
    const start = fresh({
      attrs: [{ key: "option_source", values: ["QUERY"] }],
      querySql: { option_query_id: "SELECT 1 VALUE, 1 LABEL FROM DUAL" },
    });
    render(<InputHarness start={start} onChange={onChange} />);
    await chooseType("Text");
    expect(
      await screen.findByRole("dialog", { name: "타입을 바꾸면 선택지·기본값 설정이 지워집니다" }),
    ).toBeInTheDocument();
    await clickLast("취소");
    expect(onChange).not.toHaveBeenCalled();
    await chooseType("Text");
    await clickLast("바꾸기");
    await waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ type: "TEXT", attrs: [], options: [], querySql: {} }),
      ),
    );
  });

  it("asks first when changing the plugin would drop the params typed in", async () => {
    server.use(
      http.get(`${API}/admin/action-plugins`, () =>
        HttpResponse.json([
          { key: "a", label: "플러그인 A", params: [{ name: "v", label: "값", required: true }] },
          { key: "b", label: "플러그인 B", params: [] },
        ]),
      ),
    );
    const onChange = vi.fn();
    const start = fresh({
      type: "CHECKBOX",
      attrs: [
        { key: "action_type", values: ["PLUGIN"] },
        { key: "action_key", values: ["a"] },
        { key: "action_param.v", values: ["x"] },
      ],
    });
    render(<InputHarness start={start} onChange={onChange} />);
    const pick = async () => {
      await userEvent.click(screen.getByLabelText("플러그인"));
      await userEvent.click(await screen.findByTitle("플러그인 B"));
    };
    await pick();
    expect(
      await screen.findByRole("dialog", { name: "플러그인을 바꾸면 입력한 인자가 지워집니다" }),
    ).toBeInTheDocument();
    await clickLast("취소");
    expect(onChange).not.toHaveBeenCalled();
    await pick();
    await clickLast("바꾸기");
    await waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith(
        expect.objectContaining({
          attrs: [
            { key: "action_type", values: ["PLUGIN"] },
            { key: "action_key", values: ["b"] },
          ],
        }),
      ),
    );
  });
});

describe("PropertyPanel · Item 입력 안내 (P9zq)", () => {
  const types = [
    {
      id: 1,
      typeCode: "BLOCK",
      typeName: "Block",
      listQueryId: 5,
      needRevision: true,
      use: true,
      userDefined: false,
    },
    {
      id: 2,
      typeCode: "USER_DEFINED",
      typeName: "User Defined",
      listQueryId: null,
      needRevision: false,
      use: true,
      userDefined: true,
    },
  ];
  const ud: ESection = {
    ...saved[0],
    sectionKey: "ud",
    name: "Dashboards",
    subcatType: "USER_DEFINED",
    minItems: 1,
    itemLabel: "Dashboard",
  };
  const panel = (section: ESection, mode: "edit" | "display" | "readonly" = "edit") => {
    const onSectionChange = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PropertyPanel
          scope="P"
          section={section}
          attrDefs={DEFS}
          codes={CODES}
          subcatTypes={types}
          querySqlById={{}}
          mode={mode}
          onSectionChange={onSectionChange}
          onInputChange={() => {}}
        />
      </QueryClientProvider>,
    );
    return onSectionChange;
  };

  it("shows the three guidance fields with their help for a User Defined section only", () => {
    panel(ud);
    expect(screen.getByText("Item 입력 안내")).toBeInTheDocument();
    expect(screen.getByLabelText(/^Item 명칭/)).toHaveValue("Dashboard");
    expect(screen.getByLabelText(/^Item 명칭/)).toHaveAttribute("placeholder", "예: Dashboard");
    expect(screen.getByLabelText(/^입력 안내/).tagName).toBe("TEXTAREA");
    expect(screen.getByText("이름 입력칸 위에 항상 표시합니다.")).toBeInTheDocument();
    expect(screen.getByLabelText(/^이름 입력 예시/)).toHaveValue("");
    cleanup();
    panel({ ...ud, sectionKey: "block", subcatType: "BLOCK" });
    expect(screen.queryByLabelText(/^Item 명칭/)).not.toBeInTheDocument();
  });

  it("puts the typed guidance into the section, null when emptied", async () => {
    const onSectionChange = panel(ud);
    await userEvent.type(screen.getByLabelText(/^이름 입력 예시/), "예");
    expect(onSectionChange).toHaveBeenLastCalledWith({ itemPlaceholder: "예" });
    await userEvent.clear(screen.getByLabelText(/^Item 명칭/));
    expect(onSectionChange).toHaveBeenLastCalledWith({ itemLabel: null });
  });

  it("tells when a field is over its UTF-8 byte limit", async () => {
    panel({ ...ud, itemLabel: "가".repeat(34) });
    expect(screen.getByText("UTF-8 기준 100바이트 이내로 입력하세요.")).toBeInTheDocument();
  });

  it("can be edited on a published version, not when read only", () => {
    panel(ud, "display");
    expect(screen.getByLabelText(/^Item 명칭/)).toBeEnabled();
    cleanup();
    panel(ud, "readonly");
    expect(screen.getByLabelText(/^Item 명칭/)).toBeDisabled();
  });
});

describe("PropertyPanel · Input Group (P9zg)", () => {
  const checkZoneName = (name: string) =>
    name.toLowerCase() === "common"
      ? "Common은 Input Group이 없는 Input의 구역 이름이라 쓸 수 없습니다"
      : name === "Reg"
        ? "같은 이름의 구역이 있습니다"
        : null;
  const base = {
    scope: "P" as const,
    attrDefs: DEFS,
    codes: CODES,
    subcatTypes: [],
    querySqlById: {},
    groups: ["Env", "Reg"],
    checkZoneName,
    onSectionChange: vi.fn(),
    onInputChange: vi.fn(),
    onInputGroupChange: vi.fn(),
    onGroupRename: vi.fn(),
  };
  const panel = (over: Partial<Parameters<typeof PropertyPanel>[0]>) => {
    const props = { ...base, mode: "edit" as const, ...over };
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <PropertyPanel {...props} />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    return props;
  };
  const input = saved[0].inputs[0];

  it("puts a common Input into an Input Group or back into Common", async () => {
    const p = panel({ input, inputSubcat: null });
    await openArea("위치와 Input Key");
    await userEvent.click(screen.getByLabelText("Input 위치"));
    const options = [...document.querySelectorAll(".ant-select-item-option")];
    expect(options.map((o) => o.textContent)).toEqual(["Common · 별도 Group 없음", "Env", "Reg"]);
    await userEvent.click(screen.getByTitle("Env"));
    expect(p.onInputGroupChange).toHaveBeenCalledWith(input.uid, "Env");
  });

  it("has no Input 위치 for an Item Section Input, and none to change on a published version", async () => {
    panel({ input, inputSubcat: "BLOCK" });
    await openArea("위치와 Input Key");
    expect(screen.queryByLabelText("Input 위치")).not.toBeInTheDocument();
    cleanup();
    panel({ input: { ...input, inputGroup: "Env" }, inputSubcat: null, mode: "display" });
    await openArea("위치와 Input Key");
    expect(screen.getByLabelText("Input 위치")).toBeDisabled();
  });

  it("has no name field for the common Section", () => {
    panel({ section: saved[0] });
    expect(screen.queryByLabelText("Group 이름")).not.toBeInTheDocument();
  });

  it("renames an Input Group on leaving the field, only when the name is allowed", async () => {
    const p = panel({ group: "Env" });
    const field = screen.getByLabelText("Group 이름");
    expect(field).toHaveValue("Env");
    await userEvent.clear(field);
    await userEvent.type(field, "common");
    expect(
      screen.getByText("Common은 Input Group이 없는 Input의 구역 이름이라 쓸 수 없습니다"),
    ).toBeInTheDocument();
    await userEvent.tab();
    expect(p.onGroupRename).not.toHaveBeenCalled();
    await userEvent.clear(field);
    await userEvent.type(field, "Environment{Enter}");
    expect(p.onGroupRename).toHaveBeenCalledWith("Env", "Environment");
  });

  it("keeps an Item Section name that clashes with another zone out of the definition", async () => {
    const p = panel({ section: { ...saved[0], subcatType: "BLOCK", name: "Block" } });
    const field = screen.getByLabelText("Group 이름");
    await userEvent.clear(field);
    await userEvent.type(field, "Reg");
    expect(screen.getByText("같은 이름의 구역이 있습니다")).toBeInTheDocument();
    expect(p.onSectionChange).not.toHaveBeenCalledWith({ name: "Reg" });
    await userEvent.type(field, "ion");
    expect(p.onSectionChange).toHaveBeenLastCalledWith({ name: "Region" });
  });
});

describe("PropertyPanel · 선행 연결", () => {
  const SOURCES: LinkSource[] = [
    {
      systemCode: "JIRA",
      systemName: "Jira",
      scope: "P",
      published: true,
      inputs: [
        {
          inputKey: "out_path",
          label: "출력 경로",
          type: "TEXT",
          multi: false,
          subcatType: null,
          required: false,
        },
        {
          inputKey: "key",
          label: "키",
          type: "TEXT",
          multi: false,
          subcatType: null,
          required: true,
        },
        {
          inputKey: "mods",
          label: "모듈",
          type: "BUTTON",
          multi: true,
          subcatType: null,
          required: false,
        },
        {
          inputKey: "blk",
          label: "Block 경로",
          type: "TEXT",
          multi: false,
          subcatType: "BLOCK",
          required: false,
        },
      ],
    },
  ];
  const OPTIONAL_SOURCE_WARNING =
    "원본 칸이 선행에서 필수가 아니어서, 비어 있으면 이 등록이 '입력 필요'로 남습니다";
  const linkTo = (inputKey: string, mode: "LINK" | "PREFILL" = "LINK") => ({
    mode,
    systemCode: "JIRA",
    systemName: "Jira",
    inputKey,
  });

  it("warns when a required Link reads an Input the predecessor does not require", async () => {
    await show({ ...saved[0].inputs[0], required: true, reuse: linkTo("out_path") });
    expect(screen.getByText(OPTIONAL_SOURCE_WARNING)).toBeInTheDocument();
  });

  it.each([
    ["an optional Link", { required: false, reuse: linkTo("out_path") }],
    ["a Prefill", { required: true, reuse: linkTo("out_path", "PREFILL") }],
    ["a required source", { required: true, reuse: linkTo("key") }],
  ])("does not warn for %s", async (_, patch) => {
    await show({ ...saved[0].inputs[0], ...patch });
    expect(screen.queryByText(OPTIONAL_SOURCE_WARNING)).not.toBeInTheDocument();
  });

  async function show(
    start: EInput,
    onChange = vi.fn(),
    mode: "edit" | "display" = "edit",
    sources = SOURCES,
  ) {
    function Harness() {
      const [input, setInput] = useState(start);
      return (
        <PropertyPanel
          scope="P"
          input={input}
          inputSubcat={null}
          linkSources={sources}
          attrDefs={DEFS}
          codes={CODES}
          subcatTypes={[]}
          querySqlById={{}}
          mode={mode}
          onSectionChange={() => {}}
          onInputChange={(i) => {
            setInput(i);
            onChange(i);
          }}
        />
      );
    }
    render(
      <MemoryRouter initialEntries={["/admin/systems/1?tab=inputs"]}>
        <QueryClientProvider client={new QueryClient()}>
          <Harness />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    await openArea("선행 연결");
    return onChange;
  }

  it("offers a multi-select Dropdown only the multi-select Dropdowns (P9zzi)", async () => {
    const dd = (inputKey: string, label: string, multi: boolean) => ({
      inputKey,
      label,
      type: "DROPDOWN",
      multi,
      subcatType: null,
      required: false,
    });
    const sources: LinkSource[] = [
      {
        ...SOURCES[0],
        inputs: [...SOURCES[0].inputs, dd("tags", "태그", true), dd("pick", "선택", false)],
      },
    ];
    const start: EInput = {
      ...saved[0].inputs[0],
      type: "DROPDOWN",
      attrs: [
        { key: "option_source", values: ["STATIC"] },
        { key: "multi_yn", values: ["Y"] },
      ],
    };
    await show(start, vi.fn(), "edit", sources);
    await userEvent.click(screen.getByLabelText("연결 원본"));
    expect(await screen.findByTitle("Jira · 태그 (tags)")).toBeInTheDocument();
    expect(screen.queryByTitle("Jira · 선택 (pick)")).not.toBeInTheDocument();
  });

  it("points to the 선후행 · 연결 tab when there is no predecessor yet", async () => {
    await show(saved[0].inputs[0], vi.fn(), "edit", []);
    expect(screen.getByText("선행 System이 없습니다")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "선후행 · 연결 탭으로 →" })).toHaveAttribute(
      "href",
      "/admin/systems/1?tab=deps",
    );
  });

  it("names the predecessors that have no published version to link to", async () => {
    const draftOnly: LinkSource = {
      systemCode: "RTL",
      systemName: "RTLCIC",
      scope: "P",
      published: false,
      inputs: [],
    };
    await show(saved[0].inputs[0], vi.fn(), "edit", [...SOURCES, draftOnly]);
    expect(screen.getByText("발행된 버전이 없어 연결할 수 없는 선행: RTLCIC")).toBeInTheDocument();
    expect(screen.queryByText("선행 System이 없습니다")).not.toBeInTheDocument();
  });

  it("leaves a PR predecessor out of a P System's sources and says why", async () => {
    // spec.md → PR 선행 → P 후행: guidance only, no Input link.
    const pom: LinkSource = {
      ...SOURCES[0],
      systemCode: "POM",
      systemName: "POM",
      scope: "PR",
    };
    await show(saved[0].inputs[0], vi.fn(), "edit", [...SOURCES, pom]);
    expect(screen.getByText("Revision별 선행(POM)은 연결할 수 없습니다")).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("연결 원본"));
    expect(await screen.findByTitle("Jira · 출력 경로 (out_path)")).toBeInTheDocument();
    expect(screen.queryByTitle("POM · 출력 경로 (out_path)")).not.toBeInTheDocument();
  });

  it("links a compatible predecessor Input, then switches it to Prefill", async () => {
    const onChange = await show(saved[0].inputs[0]);
    await userEvent.click(screen.getByLabelText("연결 원본"));
    expect(await screen.findByTitle("Jira · 출력 경로 (out_path)")).toBeInTheDocument();
    expect(screen.queryByTitle(/모듈/)).not.toBeInTheDocument(); // multi Button → Text
    expect(screen.queryByTitle(/Block 경로/)).not.toBeInTheDocument(); // Item → 공통
    await userEvent.click(screen.getByTitle("Jira · 출력 경로 (out_path)"));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        reuse: { mode: "LINK", systemCode: "JIRA", systemName: "Jira", inputKey: "out_path" },
      }),
    );
    await userEvent.click(screen.getByText("Prefill"));
    expect(onChange.mock.calls.at(-1)![0].reuse.mode).toBe("PREFILL");
    await userEvent.click(screen.getByLabelText("연결 원본"));
    await userEvent.click(await screen.findByTitle("연결 안 함"));
    expect(onChange.mock.calls.at(-1)![0].reuse).toBeUndefined();
  });

  it("a Checkbox cannot be linked, and a published version is read-only", async () => {
    const s = addInput(saved, saved[0].uid, { inputKey: "ok", type: "CHECKBOX", label: "OK" });
    await show(s[0].inputs[1]);
    expect(screen.queryByLabelText("연결 원본")).not.toBeInTheDocument();
    cleanup();
    await show(saved[0].inputs[0], vi.fn(), "display");
    expect(screen.getByLabelText("연결 원본")).toBeDisabled();
  });
});

describe("PropertyPanel · 설정 구성 (P9zw)", () => {
  beforeEach(() => server.use(meHandler(ADMIN_ME)));
  const header = (title: string) =>
    [...document.querySelectorAll<HTMLElement>(".ant-collapse-header")].find((h) =>
      h.textContent?.startsWith(title),
    );
  const headers = () =>
    [...document.querySelectorAll(".ant-collapse-header")].map((h) => h.textContent);
  const expanded = (title: string) => header(title)?.getAttribute("aria-expanded") === "true";
  const labels = () =>
    [...document.querySelectorAll(".ant-form-item-label > label")].map((e) => e.textContent);
  type Over = Partial<Parameters<typeof PropertyPanel>[0]>;
  function Harness({ start, over }: { start: EInput; over: Over }) {
    const [input, setInput] = useState(start);
    return (
      <PropertyPanel
        scope="P"
        input={input}
        inputSubcat={null}
        linkSources={[]}
        attrDefs={DEFS}
        codes={CODES}
        subcatTypes={[]}
        querySqlById={{}}
        mode="edit"
        onSectionChange={() => {}}
        {...over}
        onInputChange={(i) => {
          setInput(i);
          over.onInputChange?.(i);
        }}
      />
    );
  }
  const panel = (input: EInput, over: Over = {}) =>
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <Harness start={input} over={over} />
        </QueryClientProvider>
      </MemoryRouter>,
    );
  const fresh = (type: "TEXT" | "DROPDOWN" | "BUTTON" | "CHECKBOX") =>
    addInput(saved, saved[0].uid, { inputKey: "n", type, label: "N" })[0].inputs[1];

  it("starts with the name, the Description and 필수 입력, then the save note", () => {
    panel(saved[0].inputs[0], { groups: ["Env"] });
    expect(labels()).toEqual(["Input 이름", "설명 · Description"]);
    expect(screen.getByLabelText("설명 · Description")).toHaveAttribute(
      "placeholder",
      "어떤 정보인지, 어떻게 입력하면 되는지 알려 주세요.",
    );
    expect(screen.getByText("입력 화면에서 사용자에게 보이는 안내입니다.")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "필수 입력" })).toBeInTheDocument();
    expect(screen.getByText("Input 설정은 Draft 저장 후 발행해야 적용됩니다.")).toBeInTheDocument();
  });

  it("folds a Text's link, default, input check and location areas, with a ready note", () => {
    panel(saved[0].inputs[0]);
    expect(screen.getByText("바로 사용할 수 있는 Input이에요")).toBeInTheDocument();
    expect(headers()).toEqual([
      "선행 연결선택 사항연결 안 함",
      "기본값선택 사항없음",
      "입력 검증선택 사항없음",
      "위치와 Input Key상세a · 발행됨 · 변경 불가",
    ]);
    expect(headers().some((h) => h?.startsWith("값 규칙"))).toBe(false);
  });

  it("puts the location, the type and the key in 위치와 Input Key", async () => {
    panel(saved[0].inputs[0], { groups: ["Env"] });
    await openArea("위치와 Input Key");
    expect(labels()).toEqual([
      "Input 이름",
      "설명 · Description",
      "Input 위치",
      "타입",
      "Input Key",
    ]);
    await userEvent.click(screen.getByLabelText("Input 위치"));
    const options = [...document.querySelectorAll(".ant-select-item-option")];
    expect(options.map((o) => o.textContent)).toEqual(["Common · 별도 Group 없음", "Env"]);
  });

  it("tells an Item Section Input's group in 위치와 Input Key, which cannot change", async () => {
    panel(saved[0].inputs[0], { inputSubcat: "BLOCK", ownerName: "Block별", groups: ["Env"] });
    await openArea("위치와 Input Key");
    expect(screen.queryByLabelText("Input 위치")).not.toBeInTheDocument();
    expect(screen.getByText("Block별 · Item별 Input Group")).toBeInTheDocument();
    expect(screen.getByText("생성 후에는 소속 Section을 바꿀 수 없습니다.")).toBeInTheDocument();
  });

  it("opens 입력 검증 when a Text has a pattern, and 기본값 when a default is set", () => {
    panel({ ...saved[0].inputs[0], attrs: [{ key: "regex", values: ["^x$"] }] });
    expect(expanded("입력 검증")).toBe(true);
    expect(header("입력 검증")).toHaveTextContent("입력 검증 규칙 있음");
    expect(expanded("기본값")).toBe(false);
    cleanup();
    panel({ ...saved[0].inputs[0], attrs: [{ key: "default_source", values: ["STATIC"] }] });
    expect(expanded("기본값")).toBe(true);
    expect(expanded("입력 검증")).toBe(false);
  });

  it.each(["DROPDOWN", "BUTTON"] as const)(
    "shows the option settings of a %s unfolded, and says when they are ready",
    async (type) => {
      panel(fresh(type));
      expect(screen.getByText("선택지 설정")).toBeInTheDocument();
      expect(screen.getByText("이 타입에 필요한 설정")).toBeInTheDocument();
      expect(screen.getByText("다음으로, 선택지를 정해 주세요")).toBeInTheDocument();
      expect(headers().map((h) => h?.split("선택 사항")[0].split("상세")[0])).toEqual([
        "선행 연결",
        "기본값",
        "위치와 Input Key",
      ]);
      expect(screen.getByRole("radio", { name: "정적 목록" })).not.toBeChecked();
      expect(screen.getByRole("radio", { name: "쿼리" })).not.toBeChecked();
      // The Segmented radio itself takes no pointer; its label does.
      await userEvent.click(screen.getByText("정적 목록"));
      expect(screen.getByRole("radio", { name: "정적 목록" })).toBeChecked();
      await userEvent.click(screen.getByRole("button", { name: "선택지 추가" }));
      await userEvent.type(screen.getByLabelText("선택지 1 저장 값"), "A");
      await userEvent.type(screen.getByLabelText("선택지 1 표시 이름"), "에이");
      expect(screen.getByText("선택지가 준비되었어요")).toBeInTheDocument();
      expect(screen.queryByText("다음으로, 선택지를 정해 주세요")).not.toBeInTheDocument();
    },
  );

  it("edits a direct list: display name first, then the saved value", async () => {
    const onChange = vi.fn();
    const start: EInput = {
      ...fresh("DROPDOWN"),
      attrs: [{ key: "option_source", values: ["STATIC"] }],
    };
    panel(start, { onInputChange: onChange });
    expect(screen.getByText("아직 선택지가 없습니다.")).toBeInTheDocument();
    expect(
      screen.getByText("선택지를 추가하고 표시 이름과 저장 값을 작성하세요."),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "선택지 추가" }));
    expect(screen.queryByText("아직 선택지가 없습니다.")).not.toBeInTheDocument();
    expect(screen.getByText("핸들을 끌어 표시 순서를 바꾸세요.")).toBeInTheDocument();
    expect(screen.getByText("위에서부터 표시됩니다")).toBeInTheDocument();
    expect(
      screen.getByText("표시 이름은 사용자에게 보이고, 저장 값은 내부에서 사용됩니다."),
    ).toBeInTheDocument();
    const name = screen.getByLabelText("선택지 1 표시 이름");
    const value = screen.getByLabelText("선택지 1 저장 값");
    expect(name.compareDocumentPosition(value) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("button", { name: "선택지 1 이동" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "선택지 1 삭제" })).toBeInTheDocument();
    await userEvent.type(name, "개발");
    await userEvent.type(value, "dev");
    expect(onChange.mock.calls.at(-1)![0].options).toEqual([{ value: "dev", label: "개발" }]);
  });

  it("asks for the option query in words, to write and then to edit", async () => {
    server.use(http.post(`${API}/admin/queries/test`, () => HttpResponse.json({})));
    const query: EInput = {
      ...fresh("DROPDOWN"),
      attrs: [{ key: "option_source", values: ["QUERY"] }],
    };
    panel(query);
    expect(screen.getByText("ADMIN Query로 선택 목록을 가져옵니다.")).toBeInTheDocument();
    expect(
      screen.getByText("선택지의 표시 이름과 저장 값을 반환하는 쿼리가 필요합니다."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "조회 쿼리 작성" })).toBeInTheDocument();
    cleanup();
    panel(
      { ...query, attrs: [...query.attrs, { key: "option_query_id", values: ["88"] }] },
      { querySqlById: { 88: "SELECT 1 VALUE, 1 LABEL FROM DUAL" } },
    );
    await userEvent.click(screen.getByRole("button", { name: "조회 쿼리 편집" }));
    expect(await screen.findByRole("dialog", { name: "N · 조회 쿼리" })).toBeInTheDocument();
  });

  it("keeps the input check short, with the full guidance in a tooltip", async () => {
    panel(saved[0].inputs[0]);
    await openArea("입력 검증");
    expect(screen.getByLabelText("입력값 형식 검사")).toHaveAttribute(
      "placeholder",
      "예: ^[A-Z][A-Z0-9_]*$",
    );
    expect(
      screen.getByText("특정한 형식만 허용할 때 사용합니다. 비워 두어도 됩니다."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/값 전체를 검사하려면/)).not.toBeInTheDocument();
    await userEvent.hover(screen.getByRole("img", { name: "입력 검증 안내" }));
    expect(await screen.findByText(/값 전체를 검사하려면/)).toBeInTheDocument();
  });

  it("helps with a fixed default by whether there are options to pick from", async () => {
    const start: EInput = {
      ...fresh("DROPDOWN"),
      attrs: [
        { key: "option_source", values: ["STATIC"] },
        { key: "default_source", values: ["STATIC"] },
      ],
    };
    panel(start);
    expect(screen.getByText("선택지를 먼저 추가하면 기본값을 고를 수 있어요.")).toBeInTheDocument();
    cleanup();
    panel({ ...start, options: [{ value: "dev", label: "개발" }] });
    expect(
      screen.getByText("사용자가 나중에 바꿀 수 있습니다. 지정하지 않아도 발행할 수 있어요."),
    ).toBeInTheDocument();
  });

  it("names a Text's fixed default 처음 보여 줄 값", async () => {
    panel(
      { ...saved[0].inputs[0], attrs: [{ key: "default_source", values: ["STATIC"] }] },
      { attrDefs: [...DEFS, d("TEXT", "default_value", "기본값", "TEXT", 11)] },
    );
    expect(screen.getByLabelText("처음 보여 줄 값")).toBeInTheDocument();
  });

  it("helps a Checkbox by its Action: none, or a plugin the preview does not check", async () => {
    panel(fresh("CHECKBOX"));
    expect(screen.getByText("확인 여부만 받기")).toBeInTheDocument();
    expect(
      screen.getByText("외부 검증이 필요한 경우에만 Action을 연결하세요."),
    ).toBeInTheDocument();
    cleanup();
    server.use(http.get(`${API}/admin/action-plugins`, () => HttpResponse.json([])));
    panel({ ...fresh("CHECKBOX"), attrs: [{ key: "action_type", values: ["PLUGIN"] }] });
    expect(screen.getByText("미리보기에서는 검증하지 않습니다.")).toBeInTheDocument();
    expect(
      screen.queryByText("외부 검증이 필요한 경우에만 Action을 연결하세요."),
    ).not.toBeInTheDocument();
  });

  it("shows what a Checkbox does when checked, unfolded", () => {
    panel(fresh("CHECKBOX"));
    expect(screen.getByText("체크할 때의 동작")).toBeInTheDocument();
    expect(screen.getByLabelText("Action 방식")).toBeVisible();
    expect(header("선행 연결")).toBeUndefined();
  });

  it("tells the errors of the option settings under them, in words", () => {
    panel({ ...fresh("DROPDOWN"), isNew: false }, { issues: { rules: { errors: 2 } } });
    expect(screen.getByText("오류 2")).toBeInTheDocument();
  });

  it("moves the Input within its zone and deletes it from the bottom row", async () => {
    const onMove = vi.fn();
    const onRemove = vi.fn();
    panel(saved[0].inputs[0], { onMove, onRemove, first: true, last: false });
    expect(screen.getByText("같은 구역 안에서 이동")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "위로" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "아래로" }));
    expect(onMove).toHaveBeenCalledWith(1);
    await userEvent.click(screen.getByRole("button", { name: "삭제" }));
    expect(onRemove).toHaveBeenCalled();
    cleanup();
    panel(saved[0].inputs[0], { onMove, onRemove, first: true, last: false, mode: "display" });
    expect(screen.queryByText("같은 구역 안에서 이동")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "삭제" })).not.toBeInTheDocument();
  });

  it("names an Input Group and an Item Input Group by kind, with [Group 삭제]", async () => {
    const onRemove = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PropertyPanel
          scope="P"
          group="Env"
          attrDefs={DEFS}
          codes={CODES}
          subcatTypes={[]}
          querySqlById={{}}
          mode="edit"
          onSectionChange={() => {}}
          onInputChange={() => {}}
          onRemove={onRemove}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByText("Input Group · 한 번 입력")).toBeInTheDocument();
    expect(screen.getByLabelText("Group 이름")).toHaveValue("Env");
    await userEvent.click(screen.getByRole("button", { name: "Group 삭제" }));
    expect(onRemove).toHaveBeenCalled();
    cleanup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PropertyPanel
          scope="P"
          section={{ ...saved[0], subcatType: "BLOCK", name: "Block" }}
          attrDefs={DEFS}
          codes={CODES}
          subcatTypes={[]}
          querySqlById={{}}
          mode="edit"
          onSectionChange={() => {}}
          onInputChange={() => {}}
          onRemove={onRemove}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByText("Item별 Input Group · Item마다 입력")).toBeInTheDocument();
    expect(screen.getByLabelText("Group 이름")).toHaveValue("Block");
    expect(screen.getByRole("button", { name: "Group 삭제" })).toBeInTheDocument();
  });

  it("says what to do when nothing is selected", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PropertyPanel
          scope="P"
          attrDefs={DEFS}
          codes={CODES}
          subcatTypes={[]}
          querySqlById={{}}
          mode="edit"
          onSectionChange={() => {}}
          onInputChange={() => {}}
        />
      </QueryClientProvider>,
    );
    expect(
      screen.getByText("Input을 추가하거나 선택하면 이곳에서 이름과 값 규칙을 정할 수 있어요."),
    ).toBeInTheDocument();
  });
});

describe("PropertyPanel · 기본 설정과 상세 설정 (P9zk)", () => {
  const header = (title: string) =>
    [...document.querySelectorAll<HTMLElement>(".ant-collapse-header")].find((h) =>
      h.textContent?.startsWith(title),
    );
  const expanded = (title: string) => header(title)?.getAttribute("aria-expanded") === "true";
  const panel = (input: EInput, over: Partial<Parameters<typeof PropertyPanel>[0]> = {}) =>
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <PropertyPanel
            scope="P"
            input={input}
            inputSubcat={null}
            linkSources={[]}
            attrDefs={DEFS}
            codes={CODES}
            subcatTypes={[]}
            querySqlById={{}}
            mode="edit"
            onSectionChange={() => {}}
            onInputChange={() => {}}
            {...over}
          />
        </QueryClientProvider>
      </MemoryRouter>,
    );
  const fresh = (type: "TEXT" | "DROPDOWN" | "BUTTON" | "CHECKBOX") =>
    addInput(saved, saved[0].uid, { inputKey: "n", type, label: "N" })[0].inputs[1];

  it("draws the detail areas folded", () => {
    panel(saved[0].inputs[0], { groups: ["Env"] });
    expect(["선행 연결", "기본값", "입력 검증", "위치와 Input Key"].some(expanded)).toBe(false);
    expect(screen.queryByLabelText("Input Key")).not.toBeInTheDocument();
  });

  it("opens an area on its header and keeps the others folded", async () => {
    panel(saved[0].inputs[0]);
    await userEvent.click(header("위치와 Input Key")!);
    expect(screen.getByLabelText("Input Key")).toBeDisabled();
    expect(screen.getByText(":in_a")).toBeInTheDocument();
    expect(expanded("입력 검증")).toBe(false);
  });

  it("keeps the input check of a new Text folded", () => {
    panel(fresh("TEXT"));
    expect(expanded("입력 검증")).toBe(false);
  });

  it("draws no link area for a Checkbox and no default area for a Checkbox with an Action", () => {
    const attrDefs = [...DEFS, d("CHECKBOX", "default_source", "기본값 출처", "CODE", 10)];
    panel(fresh("CHECKBOX"), { attrDefs });
    expect(header("선행 연결")).toBeUndefined();
    expect(header("기본값")).not.toBeUndefined();
    cleanup();
    panel({ ...fresh("CHECKBOX"), attrs: [{ key: "action_type", values: ["SQL"] }] }, { attrDefs });
    expect(header("기본값")).toBeUndefined();
  });

  it("opens an area with an error or a warning and says so in words, even folded", async () => {
    panel(saved[0].inputs[0], { issues: { rules: { errors: 2 } } });
    expect(expanded("입력 검증")).toBe(true);
    expect(header("입력 검증")).toHaveTextContent("오류 2");
    await userEvent.click(header("입력 검증")!);
    expect(expanded("입력 검증")).toBe(false);
    expect(header("입력 검증")).toHaveTextContent("오류 2");
  });

  it("opens an area when a new error comes for it", () => {
    const { rerender } = panel(saved[0].inputs[0]);
    expect(expanded("기본값")).toBe(false);
    rerender(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <PropertyPanel
            scope="P"
            input={saved[0].inputs[0]}
            inputSubcat={null}
            linkSources={[]}
            attrDefs={DEFS}
            codes={CODES}
            subcatTypes={[]}
            querySqlById={{}}
            mode="edit"
            onSectionChange={() => {}}
            onInputChange={() => {}}
            issues={{ default: { errors: 1 } }}
          />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(expanded("기본값")).toBe(true);
  });

  it("counts an example placeholder left in a query as an error of its area", () => {
    const input = {
      ...fresh("DROPDOWN"),
      attrs: [{ key: "option_source", values: ["QUERY"] }],
      querySql: { option_query_id: "SELECT <CODE_COLUMN> AS VALUE FROM <YOUR_TABLE>" },
    };
    panel({ ...input, isNew: false });
    expect(screen.getByText("오류 1")).toBeInTheDocument();
  });

  it("warns on the link area when a required Link reads an optional source", () => {
    const source: LinkSource = {
      systemCode: "JIRA",
      systemName: "Jira",
      scope: "P",
      published: true,
      inputs: [
        {
          inputKey: "out",
          label: "출력",
          type: "TEXT",
          multi: false,
          subcatType: null,
          required: false,
        },
      ],
    };
    const input = {
      ...saved[0].inputs[0],
      required: true,
      reuse: { mode: "LINK" as const, systemCode: "JIRA", systemName: "Jira", inputKey: "out" },
    };
    panel(input, { linkSources: [source] });
    expect(expanded("선행 연결")).toBe(true);
    expect(header("선행 연결")).toHaveTextContent("경고Link · Jira");
    expect(header("기본값")).toHaveTextContent("Link로 사용 안 함");
  });
});

// --- option APIs (spec.md → 옵션 API, P9zzh) ---------------------------------------------------

const API_DEFS = [
  ...DEFS,
  d("DROPDOWN", "option_api_key", "옵션 API", "TEXT", 3),
  d("BUTTON", "option_api_key", "옵션 API", "TEXT", 4),
];
const API_CODES = {
  ...CODES,
  OPTION_SOURCE: [...CODES.OPTION_SOURCE, { code: "API", name: "API로 가져오기" }],
};
const OPTION_APIS = {
  apis: [
    { key: "jira_instances", label: "Jira 목록", params: [] },
    {
      key: "jira_projects",
      label: "Jira – Project 목록",
      params: [{ name: "jira", label: "Jira", required: true, kind: "JIRA" }],
    },
    {
      key: "jira_issue_types",
      label: "Jira – Issue Type 목록",
      params: [
        { name: "jira", label: "Jira", required: true, kind: "JIRA" },
        { name: "project_key", label: "Jira Project Key", required: true, kind: "TEXT" },
      ],
    },
  ],
  jiraInstances: [
    { key: "JIRA_A", name: "DS Jira" },
    { key: "JIRA_B", name: "MX Jira" },
  ],
};

describe("PropertyPanel option APIs", () => {
  beforeEach(() =>
    server.use(
      meHandler(ADMIN_ME),
      http.get(`${API}/admin/option-apis`, () => HttpResponse.json(OPTION_APIS)),
    ),
  );
  const dropdown = (attrs: { key: string; values: string[] }[]) => {
    const s = addInput(saved, saved[0].uid, { inputKey: "proj", type: "DROPDOWN", label: "P" });
    return { ...s[0].inputs[1], attrs };
  };
  const last = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls.at(-1)![0] as EInput;

  it("picks the API source and a registered option API", async () => {
    const onChange = vi.fn();
    render(
      <InputHarness start={dropdown([])} onChange={onChange} defs={API_DEFS} codes={API_CODES} />,
    );
    await userEvent.click(screen.getByText("API로 가져오기"));
    expect(screen.getByText("미리 등록된 API로 선택 목록을 가져옵니다.")).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("API"));
    await userEvent.click(await screen.findByTitle("Jira 목록"));
    expect(last(onChange).attrs).toEqual([
      { key: "option_source", values: ["API"] },
      { key: "option_api_key", values: ["jira_instances"] },
    ]);
  });

  it("takes the Jira from a Jira list Input only, or fixes a configured one", async () => {
    const onChange = vi.fn();
    const start = dropdown([
      { key: "option_source", values: ["API"] },
      { key: "option_api_key", values: ["jira_projects"] },
    ]);
    render(
      <InputHarness
        start={start}
        onChange={onChange}
        defs={API_DEFS}
        codes={API_CODES}
        templateInputs={[
          { inputKey: "memo", label: "Memo" },
          { inputKey: "jira", label: "Jira 종류", jiraList: true },
        ]}
      />,
    );
    await userEvent.click(await screen.findByLabelText("Jira를 고르는 Input"));
    expect(await screen.findByTitle("Jira 종류 (jira)")).toBeInTheDocument();
    expect(screen.queryByTitle("Memo (memo)")).not.toBeInTheDocument();
    await userEvent.click(screen.getByTitle("Jira 종류 (jira)"));
    expect(last(onChange).attrs).toContainEqual({
      key: "option_api_param.jira",
      values: ["{{in.jira}}"],
    });

    await userEvent.click(screen.getByLabelText("고정"));
    await userEvent.click(screen.getByLabelText("고정할 Jira"));
    await userEvent.click(await screen.findByTitle("MX Jira (JIRA_B)"));
    expect(last(onChange).attrs).toContainEqual({
      key: "option_api_param.jira",
      values: ["JIRA_B"],
    });
    expect(screen.getByText("고정하면 사용자 화면에 Jira 선택 칸이 없습니다.")).toBeInTheDocument();
  });

  it("asks for a Jira list Input first when there is none", async () => {
    const start = dropdown([
      { key: "option_source", values: ["API"] },
      { key: "option_api_key", values: ["jira_projects"] },
    ]);
    render(
      <InputHarness
        start={start}
        defs={API_DEFS}
        codes={API_CODES}
        templateInputs={[{ inputKey: "memo", label: "Memo" }]}
      />,
    );
    expect(await screen.findByLabelText("Jira를 고르는 Input")).toBeDisabled();
  });

  it("fills a text param of the option API from another Input", async () => {
    const onChange = vi.fn();
    const start = dropdown([
      { key: "option_source", values: ["API"] },
      { key: "option_api_key", values: ["jira_issue_types"] },
      { key: "option_api_param.jira", values: ["JIRA_A"] },
    ]);
    render(
      <InputHarness
        start={start}
        onChange={onChange}
        defs={API_DEFS}
        codes={API_CODES}
        templateInputs={[{ inputKey: "jira_project", label: "Project" }]}
      />,
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Jira Project Key에 Input 값 넣기" }),
    );
    await userEvent.click(await screen.findByText("Project (jira_project)"));
    expect(last(onChange).attrs).toContainEqual({
      key: "option_api_param.project_key",
      values: ["{{in.jira_project}}"],
    });
  });

  it("allows no default for an API source", async () => {
    const start = dropdown([
      { key: "option_source", values: ["API"] },
      { key: "option_api_key", values: ["jira_instances"] },
    ]);
    render(<InputHarness start={start} defs={API_DEFS} codes={API_CODES} />);
    await openArea("기본값");
    expect(
      screen.getByText("API로 가져오는 선택지에는 기본값을 둘 수 없습니다."),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("기본값 출처"));
    const list = await screen.findByRole("listbox");
    expect(
      within(list)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["NONE"]);
  });
});
