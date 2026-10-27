import { cleanup, render, screen } from "@testing-library/react";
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
import { addInput, fromDefinition, type EInput, type ESection } from "./definitionModel";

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

  it("locks key and type of a saved input", () => {
    render(<InputHarness start={saved[0].inputs[0]} />);
    expect(screen.getByLabelText("Input Key")).toBeDisabled();
    expect(screen.getByLabelText("라벨")).toBeEnabled();
  });

  it("lets a new input change key and type", () => {
    const s = addInput(saved, saved[0].uid, { inputKey: "b", type: "TEXT", label: "B" });
    render(<InputHarness start={s[0].inputs[1]} />);
    expect(screen.getByLabelText("Input Key")).toBeEnabled();
  });

  it("tells what the input key is used for", () => {
    render(<InputHarness start={saved[0].inputs[0]} />);
    expect(screen.getByText(":in_a")).toBeInTheDocument();
  });

  it("edits label, required and a text attribute", async () => {
    const onChange = vi.fn();
    render(<InputHarness start={saved[0].inputs[0]} onChange={onChange} />);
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

  it("puts static options, like the option query, right under the option source", () => {
    const s = addInput(saved, saved[0].uid, { inputKey: "bt", type: "BUTTON", label: "BT" });
    const at = (source: string) => {
      cleanup();
      render(
        <InputHarness
          start={{ ...s[0].inputs[1], attrs: [{ key: "option_source", values: [source] }] }}
        />,
      );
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
      const els = at(source);
      for (let i = 1; i < els.length; i++)
        expect(
          els[i - 1].compareDocumentPosition(els[i]) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
    }
  });

  it("orders fields as they are filled in: label, type, key, …, link, then the default", () => {
    render(
      <MemoryRouter>
        <InputHarness start={saved[0].inputs[0]} linkSources={[]} />
      </MemoryRouter>,
    );
    const labels = [...document.querySelectorAll(".ant-form-item-label > label")].map(
      (e) => e.textContent,
    );
    expect(labels).toEqual([
      "라벨",
      "타입",
      "Input Key",
      "설명",
      "입력값 형식 검사",
      "선행 연결",
      "기본값 출처",
    ]);
  });

  it("tells that the format check is on the value PM types", () => {
    render(<InputHarness start={saved[0].inputs[0]} />);
    expect(
      screen.getByText(/PM이 이 칸에 입력한 값을 저장할 때 형식을 검사합니다/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/\^\[A-Z\]\{3\}-\\d\+\$ → ABC-12 통과, abc-12 막힘/),
    ).toBeInTheDocument();
  });

  it("shows 없음 as the default source until another is chosen, with no clear button", async () => {
    const onChange = vi.fn();
    render(<InputHarness start={saved[0].inputs[0]} onChange={onChange} />);
    const item = screen.getByLabelText("기본값 출처").closest(".ant-form-item")!;
    expect(item).toHaveTextContent("없음");
    expect(item.querySelector(".ant-select-clear")).toBeNull();
    await userEvent.click(screen.getByLabelText("기본값 출처"));
    await userEvent.click(await screen.findByTitle("고정 값"));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ attrs: [{ key: "default_source", values: ["STATIC"] }] }),
    );
  });

  it("tells what to enter as the default", () => {
    const s = addInput(saved, saved[0].uid, { inputKey: "dd", type: "DROPDOWN", label: "DD" });
    render(<InputHarness start={s[0].inputs[1]} />);
    expect(
      screen.getByText(/Registration이 만들어질 때 이 칸에 미리 채울 값입니다/),
    ).toBeInTheDocument();
  });

  it("edits the SQL of a query attribute in place", async () => {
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
    const sql = screen.getByLabelText("SQL");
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
    expect(screen.getByLabelText("SQL")).toHaveValue(
      "SELECT <CODE_COLUMN> AS VALUE, <NAME_COLUMN> AS LABEL\nFROM <YOUR_TABLE>\nWHERE PROJECT = :project_code AND REVISION = :revision",
    );
    expect(screen.getByText("쿼리에 사용 가능한 바인드 변수")).toBeInTheDocument();
    expect(screen.getByText(":revision")).toBeInTheDocument();
    expect(screen.getByText(":in_a")).toBeInTheDocument();
    expect(screen.queryByText(":item_name")).not.toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("옵션 출처"));
    await userEvent.click(await screen.findByTitle("정적 목록"));
    expect((onChange.mock.calls.at(-1)![0] as EInput).querySql).toEqual({});
  });

  it("only allows display fields on a published version", () => {
    render(<InputHarness start={saved[0].inputs[0]} mode="display" />);
    expect(screen.getByLabelText("라벨")).toBeEnabled();
    expect(screen.getByLabelText("설명")).toBeEnabled();
    expect(screen.getByRole("switch", { name: "필수" })).toBeDisabled();
    expect(screen.getByLabelText("입력값 형식 검사")).toBeDisabled();
  });

  it("keeps query SQL read-only on a published version", () => {
    const start = {
      ...saved[0].inputs[0],
      type: "DROPDOWN" as const,
      attrs: [
        { key: "option_source", values: ["QUERY"] },
        { key: "option_query_id", values: ["88"] },
      ],
    };
    render(<InputHarness start={start} mode="display" />);
    expect(screen.getByLabelText("SQL")).toHaveAttribute("readonly");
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
    expect(
      screen.getByText(/\[Input 값 넣기\]로 PM이 입력한 값을 쓸 수 있습니다/),
    ).toBeInTheDocument();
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

  it("puts the Input Group right after the Input Key", () => {
    panel({ input, inputSubcat: null, linkSources: [] });
    const labels = [...document.querySelectorAll(".ant-form-item-label > label")].map(
      (e) => e.textContent,
    );
    expect(labels.slice(0, 5)).toEqual(["라벨", "타입", "Input Key", "Input Group", "설명"]);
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

  it("warns when a required Link reads an Input the predecessor does not require", () => {
    show({ ...saved[0].inputs[0], required: true, reuse: linkTo("out_path") });
    expect(screen.getByText(OPTIONAL_SOURCE_WARNING)).toBeInTheDocument();
  });

  it.each([
    ["an optional Link", { required: false, reuse: linkTo("out_path") }],
    ["a Prefill", { required: true, reuse: linkTo("out_path", "PREFILL") }],
    ["a required source", { required: true, reuse: linkTo("key") }],
  ])("does not warn for %s", (_, patch) => {
    show({ ...saved[0].inputs[0], ...patch });
    expect(screen.queryByText(OPTIONAL_SOURCE_WARNING)).not.toBeInTheDocument();
  });

  function show(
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
        <Harness />
      </MemoryRouter>,
    );
    return onChange;
  }

  it("points to the 선후행 · 연결 tab when there is no predecessor yet", () => {
    show(saved[0].inputs[0], vi.fn(), "edit", []);
    expect(screen.getByText("선행 System이 없습니다")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "선후행 · 연결 탭으로 →" })).toHaveAttribute(
      "href",
      "/admin/systems/1?tab=deps",
    );
  });

  it("names the predecessors that have no published version to link to", () => {
    const draftOnly: LinkSource = {
      systemCode: "RTL",
      systemName: "RTLCIC",
      scope: "P",
      published: false,
      inputs: [],
    };
    show(saved[0].inputs[0], vi.fn(), "edit", [...SOURCES, draftOnly]);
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
    show(saved[0].inputs[0], vi.fn(), "edit", [...SOURCES, pom]);
    expect(screen.getByText("Revision별 선행(POM)은 연결할 수 없습니다")).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("연결 원본"));
    expect(await screen.findByTitle("Jira · 출력 경로 (out_path)")).toBeInTheDocument();
    expect(screen.queryByTitle("POM · 출력 경로 (out_path)")).not.toBeInTheDocument();
  });

  it("links a compatible predecessor Input, then switches it to Prefill", async () => {
    const onChange = show(saved[0].inputs[0]);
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

  it("a Checkbox cannot be linked, and a published version is read-only", () => {
    const s = addInput(saved, saved[0].uid, { inputKey: "ok", type: "CHECKBOX", label: "OK" });
    show(s[0].inputs[1]);
    expect(screen.queryByLabelText("연결 원본")).not.toBeInTheDocument();
    cleanup();
    show(saved[0].inputs[0], vi.fn(), "display");
    expect(screen.getByLabelText("연결 원본")).toBeDisabled();
  });
});
