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
}: {
  start: EInput;
  mode?: "edit" | "display" | "readonly";
  onChange?: (i: EInput) => void;
  linkSources?: LinkSource[];
  templateInputs?: { inputKey: string; label: string }[];
  scope?: Scope;
}) {
  const [input, setInput] = useState(start);
  return (
    <QueryClientProvider client={new QueryClient()}>
      <PropertyPanel
        scope={scope}
        input={input}
        linkSources={linkSources}
        templateInputs={templateInputs}
        attrDefs={DEFS}
        codes={CODES}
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
    await openArea("Input Key");
    expect(screen.getByLabelText("Input Key")).toBeDisabled();
    expect(screen.getByLabelText("라벨")).toBeEnabled();
  });

  it("lets a new input change key and type", async () => {
    const s = addInput(saved, saved[0].uid, { inputKey: "b", type: "TEXT", label: "B" });
    render(<InputHarness start={s[0].inputs[1]} />);
    await openArea("Input Key");
    expect(screen.getByLabelText("Input Key")).toBeEnabled();
  });

  it("tells what the input key is used for", async () => {
    render(<InputHarness start={saved[0].inputs[0]} />);
    await openArea("Input Key");
    expect(screen.getByText(":in_a")).toBeInTheDocument();
  });

  it("edits label, required and a text attribute", async () => {
    const onChange = vi.fn();
    render(<InputHarness start={saved[0].inputs[0]} onChange={onChange} />);
    await openArea("값 규칙");
    await userEvent.clear(screen.getByLabelText("라벨"));
    await userEvent.type(screen.getByLabelText("라벨"), "Jira");
    await userEvent.click(screen.getByRole("switch", { name: "필수" }));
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
    expect(screen.queryByRole("button", { name: "옵션 추가" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("옵션 출처"));
    await userEvent.click(await screen.findByTitle("정적 목록"));
    await userEvent.click(screen.getByRole("button", { name: "옵션 추가" }));
    await userEvent.type(screen.getByLabelText("옵션 값"), "A");
    await userEvent.type(screen.getByLabelText("옵션 이름"), "에이");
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
      await openArea("값 규칙", "기본값");
      return [
        screen.getByLabelText("옵션 출처"),
        source === "STATIC"
          ? screen.getByRole("button", { name: "옵션 추가" })
          : screen.getByText("옵션 쿼리"),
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
      await openArea("값 규칙");
      await userEvent.click(screen.getAllByRole("button", { name: "옵션 삭제" })[0]);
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
      await openArea("값 규칙");
      screen.getAllByRole("button", { name: "옵션 옮기기" })[0].focus();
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
      await openArea("값 규칙");
      await userEvent.click(screen.getAllByRole("button", { name: "옵션 삭제" })[0]);
      expect(getAttrOf(last(onChange), "default_value")).toEqual(["B"]);
      await userEvent.type(screen.getAllByLabelText("옵션 값")[0], "X");
      expect(getAttrOf(last(onChange), "default_value")).toEqual([]);
    });

    it("picks a fixed default from the options, in the option order", async () => {
      const onChange = vi.fn();
      render(
        <InputHarness start={button([MULTI, STATIC_DEFAULT], "A", "B", "C")} onChange={onChange} />,
      );
      await openArea("값 규칙", "기본값");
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
      await openArea("값 규칙", "기본값");
      await userEvent.click(screen.getByLabelText("기본값"));
      await userEvent.click(await screen.findByTitle("B"));
      expect(getAttrOf(last(onChange), "default_value")).toEqual(["B"]);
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

  it("orders the unfolded fields: rules, link, default, then the key", async () => {
    render(
      <MemoryRouter>
        <InputHarness start={saved[0].inputs[0]} linkSources={[]} />
      </MemoryRouter>,
    );
    await openArea("값 규칙", "선행 연결", "기본값", "Input Key");
    const labels = [...document.querySelectorAll(".ant-form-item-label > label")].map(
      (e) => e.textContent,
    );
    expect(labels).toEqual([
      "라벨",
      "타입",
      "설명",
      "입력값 형식 검사",
      "선행 연결",
      "기본값 출처",
      "Input Key",
    ]);
  });

  it("tells that the format check is on the typed value, without saying PM", async () => {
    render(<InputHarness start={saved[0].inputs[0]} />);
    await openArea("값 규칙", "기본값");
    expect(
      screen.getByText(/^이 칸에 입력한 값을 저장할 때 형식을 검사합니다/),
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
    await userEvent.click(screen.getByRole("button", { name: "SQL 편집 · 테스트" }));
    const dialog = await screen.findByRole("dialog", { name: "DD · 옵션 쿼리" });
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
    await userEvent.click(screen.getByRole("button", { name: "SQL 편집 · 테스트" }));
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
    await openArea("값 규칙");
    expect(screen.getByLabelText("라벨")).toBeEnabled();
    expect(screen.getByLabelText("설명")).toBeEnabled();
    expect(screen.getByRole("switch", { name: "필수" })).toBeDisabled();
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
    await openArea("값 규칙");
    await userEvent.click(screen.getByRole("button", { name: "SQL 편집 · 테스트" }));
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
      await screen.findByRole("dialog", { name: "타입을 바꾸면 값 규칙·기본값 설정이 지워집니다" }),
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
    await userEvent.click(screen.getByLabelText("Input Group"));
    const options = [...document.querySelectorAll(".ant-select-item-option")];
    expect(options.map((o) => o.textContent)).toEqual(["없음(Common)", "Env", "Reg"]);
    await userEvent.click(screen.getByTitle("Env"));
    expect(p.onInputGroupChange).toHaveBeenCalledWith(input.uid, "Env");
  });

  it("puts the Input Group right after the type", () => {
    panel({ input, inputSubcat: null, linkSources: [] });
    const labels = [...document.querySelectorAll(".ant-form-item-label > label")].map(
      (e) => e.textContent,
    );
    expect(labels.slice(0, 4)).toEqual(["라벨", "타입", "Input Group", "설명"]);
  });

  it("has no Input Group for an Item Section Input, and none to change on a published version", () => {
    panel({ input, inputSubcat: "BLOCK" });
    expect(screen.queryByLabelText("Input Group")).not.toBeInTheDocument();
    cleanup();
    panel({ input: { ...input, inputGroup: "Env" }, inputSubcat: null, mode: "display" });
    expect(screen.getByLabelText("Input Group")).toBeDisabled();
  });

  it("has no name field for the common Section", () => {
    panel({ section: saved[0] });
    expect(screen.queryByLabelText("이름")).not.toBeInTheDocument();
  });

  it("renames an Input Group on leaving the field, only when the name is allowed", async () => {
    const p = panel({ group: "Env" });
    const field = screen.getByLabelText("Input Group 이름");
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
    const field = screen.getByLabelText("이름");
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

describe("PropertyPanel · 기본 설정과 상세 설정 (P9zk)", () => {
  const header = (title: string) =>
    [...document.querySelectorAll<HTMLElement>(".ant-collapse-header")].find((h) =>
      h.textContent?.startsWith(title),
    );
  const headers = () =>
    [...document.querySelectorAll(".ant-collapse-header")].map((h) => h.textContent);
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

  it("shows the basic settings, then the detail areas with their summaries, all folded", () => {
    panel(saved[0].inputs[0], { groups: ["Env"] });
    const labels = [...document.querySelectorAll(".ant-form-item-label > label")].map(
      (e) => e.textContent,
    );
    expect(labels).toEqual(["라벨", "타입", "Input Group", "설명"]);
    expect(screen.getByRole("switch", { name: "필수" })).toBeInTheDocument();
    expect(headers()).toEqual([
      "값 규칙형식 검사 없음",
      "선행 연결연결 안 함",
      "기본값없음",
      "Input Keya · 발행됨 · 변경 불가",
    ]);
    expect(["값 규칙", "선행 연결", "기본값", "Input Key"].some(expanded)).toBe(false);
    expect(screen.queryByLabelText("Input Key")).not.toBeInTheDocument();
  });

  it("shows the Section of an Item Section Input read-only instead of the Input Group", () => {
    panel(saved[0].inputs[0], { inputSubcat: "BLOCK", ownerName: "Block별", groups: ["Env"] });
    expect(screen.queryByLabelText("Input Group")).not.toBeInTheDocument();
    expect(screen.getByLabelText("소속")).toHaveValue("Block별");
    expect(screen.getByLabelText("소속")).toBeDisabled();
  });

  it("opens an area on its header and keeps the others folded", async () => {
    panel(saved[0].inputs[0]);
    await userEvent.click(header("Input Key")!);
    expect(screen.getByLabelText("Input Key")).toBeDisabled();
    expect(screen.getByText(":in_a")).toBeInTheDocument();
    expect(expanded("값 규칙")).toBe(false);
  });

  it.each(["DROPDOWN", "BUTTON", "CHECKBOX"] as const)(
    "opens the value rules of a new %s",
    (type) => {
      panel(fresh(type));
      expect(expanded("값 규칙")).toBe(true);
      expect(expanded("기본값")).toBe(false);
    },
  );

  it("keeps the value rules of a new Text folded", () => {
    panel(fresh("TEXT"));
    expect(expanded("값 규칙")).toBe(false);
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
    expect(expanded("값 규칙")).toBe(true);
    expect(header("값 규칙")).toHaveTextContent("오류 2");
    await userEvent.click(header("값 규칙")!);
    expect(expanded("값 규칙")).toBe(false);
    expect(header("값 규칙")).toHaveTextContent("오류 2");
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
    expect(expanded("값 규칙")).toBe(true);
    expect(header("값 규칙")).toHaveTextContent("오류 1");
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
