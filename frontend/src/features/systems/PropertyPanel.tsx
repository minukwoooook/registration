import { CloseOutlined, HolderOutlined } from "@ant-design/icons";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useQuery } from "@tanstack/react-query";
import { Fragment, useState, type ReactNode } from "react";
import {
  Button,
  Collapse,
  Dropdown,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Segmented,
  Select,
  Space,
  Switch,
  Tooltip,
  Typography,
} from "antd";
import { Link } from "react-router";
import { apiFetch } from "../../api/client";
import type { ActionPlugin, InputType, InputTypeAttrDef, Scope, SubcatType } from "../../api/types";
import { C, STATE } from "../../app/theme";
import { inOptionOrder } from "../../components/optionOrder";
import { INPUT_QUERY_PLACEHOLDERS } from "../../components/queryExamples";
import {
  PARAM_PREFIX,
  QUERY_ATTR_PURPOSE,
  canLink,
  chooseAttr,
  defaultSources,
  getAttr,
  hasStaticOptions,
  setAttr,
  visibleAttrs,
  type EInput,
  type ESection,
  type ItemGuideKey,
  type LinkEnd,
} from "./definitionModel";
import { KeyHelp } from "./KeyHelp";
import { QueryModal } from "./QueryModal";
import { settingSummary, type SettingArea, type SummaryContext } from "./settingSummary";

type CodeList = Record<string, { code: string; name: string }[]>;

/** Help under an attribute field, by attribute key (screens.md → S8 속성 패널). */
const ATTR_HELP: Record<string, string> = {
  regex:
    "이 칸에 입력한 값을 저장할 때 형식을 검사합니다. 맞지 않으면 저장되지 않습니다. 정규식으로 적고, 값 전체를 검사하려면 ^로 시작해 $로 끝내세요. 예: ^[A-Z]{3}-\\d+$ → ABC-12 통과, abc-12 막힘. 비우면 검사하지 않습니다.",
};

/** Help under 기본값 출처: its second sentence follows the option source (screens.md → S8, P9zu). */
function defaultHelp(input: EInput): string {
  const sources = defaultSources(input);
  const what = !sources.includes("QUERY")
    ? "정적 목록은 위 옵션 중 고른 값입니다."
    : !sources.includes("STATIC")
      ? "쿼리는 ADMIN Query 결과의 VALUE 컬럼입니다."
      : "고정 값은 직접 적은 값, 쿼리는 ADMIN Query 결과의 VALUE 컬럼입니다.";
  return `Registration이 만들어질 때 이 칸에 미리 채울 값입니다. ${what} 입력할 때 바꿀 수 있고, 기본값으로 채워진 칸도 채운 것으로 봅니다.`;
}

/** A predecessor System and the Inputs of its latest published version (link sources). */
export type LinkSource = {
  systemCode: string;
  systemName: string;
  scope: Scope;
  /** False: the predecessor has no published version yet, so nothing to link to. */
  published: boolean;
  inputs: (LinkEnd & { inputKey: string; label: string; required: boolean })[];
};

type Props = {
  section?: ESection;
  input?: EInput;
  /** Scope of the System: a PR System's queries may use :revision. */
  scope: Scope;
  /** Sub Category of the selected Input's Section (null: common). */
  inputSubcat?: string | null;
  /** Name of the selected Input's Item Section, shown read-only as 소속. */
  ownerName?: string;
  /** Errors and warnings of the selected Input from the last save, by detail area. */
  issues?: SummaryContext["issues"];
  /** Set by an error link: the area to open and the query whose SQL dialog to open. A new
   * `seq` asks again. */
  jump?: { area?: SettingArea; attr?: string; seq: number };
  /** Given: the 선행 연결 field is shown (spec.md → 선행 Input 연결). */
  linkSources?: LinkSource[];
  /** Successor Inputs that link to the selected Input ("Perf.dvfs_spec (LINK)"). */
  referencedBy?: string[];
  /** Inputs a plugin param may put in as {{in.<key>}} (definitionModel.templateCandidates). */
  templateInputs?: { inputKey: string; label: string }[];
  attrDefs: InputTypeAttrDef[];
  codes: CodeList;
  subcatTypes: SubcatType[];
  /** SQL of saved ADMIN Queries, by id. */
  querySqlById: Record<number, string>;
  /** edit: Draft · display: published version, only label/description/name · readonly */
  mode: "edit" | "display" | "readonly";
  onSectionChange: (patch: Partial<ESection>) => void;
  onInputChange: (next: EInput) => void;
  /** The selected Input Group head (spec.md → Input Group). */
  group?: string;
  /** The Draft's Input Groups: given, a common Section Input shows its Input Group field. */
  groups?: string[];
  /** definitionModel.zoneNameError for the editor's state; `own` is the zone's current name. */
  checkZoneName?: (name: string, kind: "group" | "item", own: string) => string | null;
  onInputGroupChange?: (inputUid: string, inputGroup: string | null) => void;
  onGroupRename?: (from: string, to: string) => void;
};

// Right pane of the S8 editor: properties of the selected Section, Input Group or Input. The
// attribute fields come from INPUT_TYPE_ATTR_DEF, so a new attribute needs no screen change.
export function PropertyPanel(props: Props) {
  if (props.section)
    return <SectionPanel key={props.section.uid} {...props} section={props.section} />;
  if (props.group !== undefined)
    return <GroupPanel key={props.group} {...props} group={props.group} />;
  if (props.input) return <InputPanel key={props.input.uid} {...props} input={props.input} />;
  return <Empty description="폼에서 Input이나 Group을 고르세요" />;
}

/** An Input Group's name: checked while typing, renamed on leaving the field or Enter. */
function GroupPanel({ group, mode, checkZoneName, onGroupRename }: Props & { group: string }) {
  const [name, setName] = useState(group);
  const error = name === group ? null : (checkZoneName?.(name, "group", group) ?? null);
  const commit = () => {
    if (name !== group && !error) onGroupRename?.(group, name);
  };
  return (
    <Form layout="vertical">
      <Form.Item
        label="Input Group 이름"
        htmlFor="grp-name"
        validateStatus={error ? "error" : undefined}
        help={error}
      >
        <Input
          id="grp-name"
          value={name}
          disabled={mode !== "edit"}
          onChange={(e) => setName(e.target.value)}
          onBlur={commit}
          onPressEnter={commit}
        />
      </Form.Item>
    </Form>
  );
}

function SectionPanel({
  section,
  subcatTypes,
  mode,
  onSectionChange,
  checkZoneName,
}: Props & { section: ESection }) {
  const edit = mode === "edit";
  // Common and listed Sections get their key from the type; only User Defined names its own.
  const userDefined = subcatTypes.some((t) => t.typeCode === section.subcatType && t.userDefined);
  // A name that clashes with another zone stays in the field only (spec.md → Input Group 이름).
  const [name, setName] = useState(section.name);
  const nameError =
    name === section.name ? null : (checkZoneName?.(name, "item", section.name) ?? null);
  return (
    <Form layout="vertical">
      <Form.Item
        label="Section Key"
        htmlFor="sec-key"
        extra={<KeyHelp kind="section" value={section.sectionKey} />}
      >
        <Input
          id="sec-key"
          value={section.sectionKey}
          disabled={!edit || !section.isNew || !userDefined}
          onChange={(e) => onSectionChange({ sectionKey: e.target.value })}
        />
      </Form.Item>
      {/* The common Section is always named Common (spec.md → Section). */}
      {section.subcatType && (
        <Form.Item
          label="이름"
          htmlFor="sec-name"
          validateStatus={nameError ? "error" : undefined}
          help={nameError}
        >
          <Input
            id="sec-name"
            value={name}
            disabled={mode === "readonly"}
            onChange={(e) => {
              const next = e.target.value;
              setName(next);
              if (!checkZoneName?.(next, "item", section.name)) onSectionChange({ name: next });
            }}
          />
        </Form.Item>
      )}
      <Form.Item label="Item Type" htmlFor="sec-subcat">
        {/* Chosen when the Item group is added, then fixed (ADR-0020). */}
        <Select
          id="sec-subcat"
          value={section.subcatType ?? ""}
          disabled
          options={[
            { value: "", label: "없음 (Common)" },
            ...subcatTypes.map((t) => ({ value: t.typeCode, label: t.typeName })),
          ]}
        />
      </Form.Item>
      {section.subcatType && (
        <Form.Item label="최소 Item 수" htmlFor="sec-min">
          <InputNumber
            id="sec-min"
            min={0}
            value={section.minItems}
            disabled={!edit}
            onChange={(v) => onSectionChange({ minItems: v ?? 0 })}
          />
        </Form.Item>
      )}
      {userDefined && (
        <ItemGuideFields
          section={section}
          disabled={mode === "readonly"}
          onChange={onSectionChange}
        />
      )}
    </Form>
  );
}

// Item guidance of a User Defined Section (screens.md → S8 설정 영역, spec.md → Section 정의).
const ITEM_GUIDE_FIELDS: {
  key: ItemGuideKey;
  label: string;
  placeholder: string;
  help: ReactNode;
  bytes: number;
  multiline?: boolean;
}[] = [
  {
    key: "itemLabel",
    label: "Item 명칭",
    placeholder: "예: Dashboard",
    help: (
      <>
        이름 라벨, 추가 버튼과 개수 안내에 사용합니다.
        <br />
        비우면 Item으로 표시합니다.
      </>
    ),
    bytes: 100,
  },
  {
    key: "itemDescription",
    label: "입력 안내",
    placeholder: "사용자가 무엇을 추가하면 되는지 설명하세요.",
    help: "이름 입력칸 위에 항상 표시합니다.",
    bytes: 1000,
    multiline: true,
  },
  {
    key: "itemPlaceholder",
    label: "이름 입력 예시",
    placeholder: "예: ABC 버그 현황",
    help: "빈 이름 입력칸 안에 표시합니다. 실제 값으로 저장하지 않습니다.",
    bytes: 200,
  },
];

const utf8Bytes = (s: string) => new TextEncoder().encode(s.trim()).length;

function ItemGuideFields({
  section,
  disabled,
  onChange,
}: {
  section: ESection;
  disabled: boolean;
  onChange: (patch: Partial<ESection>) => void;
}) {
  return (
    <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 16, marginTop: 8 }}>
      <Typography.Title level={5} style={{ fontSize: 13, marginTop: 0 }}>
        Item 입력 안내
      </Typography.Title>
      {ITEM_GUIDE_FIELDS.map((f) => {
        const value = section[f.key] ?? "";
        const tooLong = utf8Bytes(value) > f.bytes;
        const Field = f.multiline ? Input.TextArea : Input;
        return (
          <Form.Item
            key={f.key}
            label={
              <>
                {f.label}
                <span style={{ marginLeft: 5, fontSize: 10, fontWeight: 400, color: C.muted }}>
                  선택
                </span>
              </>
            }
            htmlFor={`sec-${f.key}`}
            validateStatus={tooLong ? "error" : undefined}
            help={tooLong ? `UTF-8 기준 ${f.bytes}바이트 이내로 입력하세요.` : undefined}
            extra={f.help}
          >
            <Field
              id={`sec-${f.key}`}
              value={value}
              placeholder={f.placeholder}
              disabled={disabled}
              {...(f.multiline ? { rows: 3 } : {})}
              onChange={(e) => onChange({ [f.key]: e.target.value === "" ? null : e.target.value })}
            />
          </Form.Item>
        );
      })}
    </div>
  );
}

/** Placeholders of the S8 query example left in a query attribute block publishing, so they
 * count as an error of its area (spec.md → 저장과 동시 편집). */
function placeholderIssues(
  input: EInput,
  attrs: InputTypeAttrDef[],
  querySqlById: Record<number, string>,
): Partial<Record<SettingArea, number>> {
  const out: Partial<Record<SettingArea, number>> = {};
  for (const d of attrs) {
    if (d.valueKind !== "QUERY_REF") continue;
    const sql = input.querySql[d.attrKey] ?? querySqlById[Number(getAttr(input, d.attrKey)[0])];
    if (!sql || !INPUT_QUERY_PLACEHOLDERS.some((p) => sql.toUpperCase().includes(p))) continue;
    const area = d.attrKey.startsWith("default_") ? "default" : "rules";
    out[area] = (out[area] ?? 0) + 1;
  }
  return out;
}

/** A required Link to an Input the predecessor may leave empty (spec.md → 선행 Input 연결). */
function optionalLinkSource(input: EInput, sources: LinkSource[]): boolean {
  const source = sources
    .find((s) => s.systemCode === input.reuse?.systemCode)
    ?.inputs.find((i) => i.inputKey === input.reuse?.inputKey);
  return input.required && input.reuse?.mode === "LINK" && source != null && !source.required;
}

/** The SQL dialog's title after the Input label, by what the query is for. */
const QUERY_TITLE: Partial<Record<string, string>> = {
  OPTION: "옵션 쿼리",
  DEFAULT: "기본값 쿼리",
  ACTION: "Action 쿼리",
};

const AREA_TITLE: Record<SettingArea, string> = {
  rules: "값 규칙",
  link: "선행 연결",
  default: "기본값",
  key: "Input Key",
};

function InputPanel(props: Props & { input: EInput }) {
  const { input, mode, codes, onInputChange: change } = props;
  const edit = mode === "edit";
  // Basic settings stay in view; the rest folds into areas with a summary, the link ahead of
  // the default because a Link drops the default (plan P9zk → Input 설정의 구성).
  const attrs = visibleAttrs(input, props.attrDefs);
  const plugins = useQuery({
    queryKey: ["action-plugins"],
    queryFn: () => apiFetch<ActionPlugin[]>("/admin/action-plugins"),
    enabled: input.type === "CHECKBOX",
  });
  const placeholders = placeholderIssues(input, attrs, props.querySqlById);
  const linkWarning = optionalLinkSource(input, props.linkSources ?? []);
  const issues: SummaryContext["issues"] = {};
  for (const area of Object.keys(AREA_TITLE) as SettingArea[]) {
    const errors = (props.issues?.[area]?.errors ?? 0) + (placeholders[area] ?? 0);
    const warning = !!props.issues?.[area]?.warning || (area === "link" && linkWarning);
    if (errors > 0 || warning) issues[area] = { errors, warning };
  }
  const summary = settingSummary(input, {
    attrDefs: props.attrDefs,
    systemName: (code) =>
      props.linkSources?.find((s) => s.systemCode === code)?.systemName ??
      input.reuse?.systemName ??
      undefined,
    pluginLabel: (key) => plugins.data?.find((p) => p.key === key)?.label,
    issues,
  });
  // A new Dropdown, Button or Checkbox needs its value rules set; an area with an error or a
  // warning opens when it is drawn and whenever a new one comes in.
  const flagged = Object.keys(issues).join(",");
  const [open, setOpen] = useState<string[]>(() => [
    ...(input.isNew && input.type !== "TEXT" ? ["rules"] : []),
    ...Object.keys(issues),
  ]);
  const [seenFlagged, setSeenFlagged] = useState(flagged);
  if (seenFlagged !== flagged) {
    setSeenFlagged(flagged);
    setOpen((o) => [...new Set([...o, ...Object.keys(issues)])]);
  }
  // An error link opens the area it points at, and the SQL dialog of its query.
  const jump = props.jump;
  const [seenJump, setSeenJump] = useState<number>();
  if (jump && jump.seq !== seenJump) {
    setSeenJump(jump.seq);
    if (jump.area) setOpen((o) => [...new Set([...o, jump.area!])]);
  }
  const isDefault = (d: InputTypeAttrDef) => d.attrKey.startsWith("default_");
  const attrItem = (d: InputTypeAttrDef) => (
    <Fragment key={d.attrKey}>
      <Form.Item
        label={d.label}
        htmlFor={`attr-${d.attrKey}`}
        extra={d.attrKey === "default_source" ? defaultHelp(input) : ATTR_HELP[d.attrKey]}
      >
        {d.attrKey === "action_key" ? (
          <PluginFields
            input={input}
            templateInputs={props.templateInputs ?? []}
            onInputChange={change}
            disabled={!edit}
          />
        ) : (
          <AttrField
            def={d}
            {...props}
            disabled={!edit}
            openSeq={jump?.attr === d.attrKey ? jump.seq : undefined}
          />
        )}
      </Form.Item>
      {/* Static options sit where the option query would, ahead of the default. */}
      {d.attrKey === "option_source" && hasStaticOptions(input) && (
        <OptionsEditor {...props} disabled={!edit} />
      )}
    </Fragment>
  );
  const areas: Partial<Record<SettingArea, ReactNode>> = {
    rules: attrs.filter((d) => !isDefault(d)).map(attrItem),
    link: props.linkSources && (
      <LinkField
        input={input}
        subcat={props.inputSubcat ?? null}
        scope={props.scope}
        sources={props.linkSources}
        disabled={!edit}
        onInputChange={change}
      />
    ),
    default:
      input.reuse?.mode === "LINK" ? (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          Link로 값을 받으므로 기본값을 사용하지 않습니다
        </Typography.Text>
      ) : (
        attrs.filter(isDefault).map(attrItem)
      ),
    key: (
      <Form.Item
        label="Input Key"
        htmlFor="in-key"
        extra={<KeyHelp kind="input" value={input.inputKey} />}
      >
        <Input
          id="in-key"
          value={input.inputKey}
          disabled={!edit || !input.isNew}
          onChange={(e) => change({ ...input, inputKey: e.target.value })}
        />
      </Form.Item>
    ),
  };
  return (
    <Form layout="vertical">
      {props.referencedBy && props.referencedBy.length > 0 && (
        <Typography.Paragraph style={{ color: C.incText, fontSize: 12 }}>
          {`후행이 참조합니다: ${props.referencedBy.join(", ")}`}
        </Typography.Paragraph>
      )}
      <Form.Item label="라벨" htmlFor="in-label">
        <Input
          id="in-label"
          value={input.label}
          disabled={mode === "readonly"}
          onChange={(e) => change({ ...input, label: e.target.value })}
        />
      </Form.Item>
      <Form.Item label="타입" htmlFor="in-type">
        <Select
          id="in-type"
          value={input.type}
          disabled={!edit || !input.isNew}
          onChange={(type: InputType) => {
            // Rules and defaults belong to the type, so a new type starts without them.
            const apply = () => change({ ...input, type, attrs: [], options: [], querySql: {} });
            const set =
              input.attrs.length > 0 ||
              input.options.length > 0 ||
              Object.keys(input.querySql).length > 0;
            if (!set) return apply();
            Modal.confirm({
              title: "타입을 바꾸면 값 규칙·기본값 설정이 지워집니다",
              okText: "바꾸기",
              cancelText: "취소",
              onOk: apply,
            });
          }}
          options={(codes.INPUT_TYPE ?? []).map((c) => ({ value: c.code, label: c.name }))}
        />
      </Form.Item>
      {props.inputSubcat != null && props.ownerName !== undefined && (
        <Form.Item label="소속" htmlFor="in-owner">
          <Input id="in-owner" value={props.ownerName} disabled />
        </Form.Item>
      )}
      {props.groups && props.inputSubcat == null && (
        <Form.Item label="Input Group" htmlFor="in-group">
          <Select
            id="in-group"
            value={input.inputGroup ?? ""}
            disabled={!edit}
            onChange={(g: string) => props.onInputGroupChange?.(input.uid, g || null)}
            options={[
              { value: "", label: "없음(Common)" },
              ...props.groups.map((g) => ({ value: g, label: g })),
            ]}
          />
        </Form.Item>
      )}
      <Form.Item label="설명" htmlFor="in-desc">
        <Input.TextArea
          id="in-desc"
          value={input.description ?? ""}
          disabled={mode === "readonly"}
          autoSize={{ minRows: 1, maxRows: 4 }}
          onChange={(e) => change({ ...input, description: e.target.value || null })}
        />
      </Form.Item>
      <Space style={{ marginBottom: 16 }}>
        <Switch
          aria-label="필수"
          checked={input.required}
          disabled={!edit}
          onChange={(required) => change({ ...input, required })}
        />
        필수
      </Space>
      <Collapse
        size="small"
        activeKey={open}
        onChange={(keys) => setOpen(typeof keys === "string" ? [keys] : keys)}
        items={(Object.keys(AREA_TITLE) as SettingArea[])
          .filter((key) => summary[key] && areas[key] !== undefined)
          .map((key) => ({
            key,
            label: AREA_TITLE[key],
            extra: <AreaSummary {...summary[key]!} />,
            children: areas[key],
          }))}
      />
    </Form>
  );
}

function AreaSummary({ text, issue }: { text: string; issue?: string }) {
  return (
    <span style={{ fontSize: 11, color: C.muted }}>
      {issue && (
        <b
          style={{
            marginRight: 6,
            color: issue.startsWith("오류") ? STATE.error.fg : C.warn,
          }}
        >
          {issue}
        </b>
      )}
      {text}
    </span>
  );
}

/** 선행 연결: a compatible Input of a predecessor, then Link or Prefill. A change needs a new
 * version, so only the Draft edits it. */
function LinkField({
  input,
  subcat,
  scope,
  sources,
  disabled,
  onInputChange: change,
}: {
  input: EInput;
  subcat: string | null;
  scope: Scope;
  sources: LinkSource[];
  disabled: boolean;
  onInputChange: (next: EInput) => void;
}) {
  const multi = input.type === "BUTTON" && getAttr(input, "multi_yn")[0] === "Y";
  // A PR predecessor of a P System is guidance only (spec.md → PR 선행 → P 후행).
  const prOnly = scope === "P" ? sources.filter((s) => s.scope === "PR") : [];
  const options = sources
    .filter((s) => !prOnly.includes(s))
    .flatMap((s) =>
      s.inputs
        .filter((i) => canLink(i, { type: input.type, multi }, subcat))
        .map((i) => {
          const label = `${s.systemName} · ${i.label} (${i.inputKey})`;
          return { value: `${s.systemCode}.${i.inputKey}`, label, title: label, system: s };
        }),
    );
  const unpublished = sources.filter((s) => !s.published).map((s) => s.systemName);
  const current = input.reuse ? `${input.reuse.systemCode}.${input.reuse.inputKey}` : "";
  const optionalSource = optionalLinkSource(input, sources);
  const pick = (value: string) => {
    const o = options.find((x) => x.value === value);
    change({
      ...input,
      reuse: o
        ? {
            mode: input.reuse?.mode ?? "LINK",
            systemCode: o.system.systemCode,
            systemName: o.system.systemName,
            inputKey: value.slice(o.system.systemCode.length + 1),
          }
        : undefined,
    });
  };
  return (
    <Form.Item
      label="선행 연결"
      htmlFor="link-source"
      extra="Link = 읽기 전용, 선행 값을 항상 따라감 · Prefill = 비어 있을 때 복사 후 수정 가능"
    >
      <Space orientation="vertical" style={{ width: "100%" }}>
        <Select
          id="link-source"
          aria-label="연결 원본"
          disabled={disabled}
          value={current}
          onChange={pick}
          notFoundContent="연결할 수 있는 선행 Input이 없습니다"
          options={[
            { value: "", label: "연결 안 함", title: "연결 안 함" },
            ...options.map(({ value, label, title }) => ({ value, label, title })),
          ]}
        />
        {sources.length === 0 && (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            <span>선행 System이 없습니다</span> · <Link to="?tab=deps">선후행 · 연결 탭으로 →</Link>
          </Typography.Text>
        )}
        {unpublished.length > 0 && (
          <Typography.Text type="warning" style={{ fontSize: 12 }}>
            {`발행된 버전이 없어 연결할 수 없는 선행: ${unpublished.join(", ")}`}
          </Typography.Text>
        )}
        {prOnly.length > 0 && (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {`Revision별 선행(${prOnly.map((s) => s.systemName).join(", ")})은 연결할 수 없습니다`}
          </Typography.Text>
        )}
        {input.reuse && (
          <Segmented
            disabled={disabled}
            value={input.reuse.mode}
            onChange={(mode: "LINK" | "PREFILL") =>
              change({ ...input, reuse: { ...input.reuse!, mode } })
            }
            options={[
              { value: "LINK", label: "Link" },
              { value: "PREFILL", label: "Prefill" },
            ]}
          />
        )}
        {optionalSource && (
          <Typography.Text type="warning" style={{ fontSize: 12 }}>
            원본 칸이 선행에서 필수가 아니어서, 비어 있으면 이 등록이 &apos;입력 필요&apos;로
            남습니다
          </Typography.Text>
        )}
      </Space>
    </Form.Item>
  );
}

function AttrField({
  def,
  input,
  codes,
  querySqlById,
  scope,
  inputSubcat,
  templateInputs,
  onInputChange: change,
  disabled,
  openSeq,
}: Props & { def: InputTypeAttrDef; input: EInput; disabled: boolean; openSeq?: number }) {
  const id = `attr-${def.attrKey}`;
  const values = getAttr(input, def.attrKey);
  const set = (v: string[]) => change(chooseAttr(input, def.attrKey, v, scope));

  // No default source saved means none: show 없음 and offer no way to empty it.
  const noneByDefault = def.attrKey === "default_source";
  switch (def.valueKind) {
    case "CODE": {
      // The default source follows the option source; a fixed one is 정적 목록 there (P9zu).
      const allowed = noneByDefault ? defaultSources(input) : null;
      const name = (c: { code: string; name: string }) =>
        noneByDefault && c.code === "STATIC" && hasStaticOptions(input) ? "정적 목록" : c.name;
      return (
        <Select
          id={id}
          allowClear={!noneByDefault}
          disabled={disabled}
          value={values[0] ?? (noneByDefault ? "NONE" : undefined)}
          onChange={(v?: string) => set(v ? [v] : [])}
          options={(codes[def.attrKey.toUpperCase()] ?? [])
            .filter((c) => !allowed || allowed.includes(c.code) || c.code === values[0])
            .map((c) => ({ value: c.code, label: name(c), title: name(c) }))}
        />
      );
    }
    case "YN":
      return (
        <Switch
          id={id}
          aria-label={def.label}
          disabled={disabled}
          checked={values[0] === "Y"}
          onChange={(on) => set([on ? "Y" : "N"])}
        />
      );
    case "NUMBER":
      return (
        <InputNumber
          id={id}
          disabled={disabled}
          value={values[0] ? Number(values[0]) : null}
          onChange={(v) => set(v == null ? [] : [String(v)])}
        />
      );
    case "QUERY_REF": {
      const saved = querySqlById[Number(values[0])] ?? "";
      const purpose = QUERY_ATTR_PURPOSE[def.attrKey] ?? "OPTION";
      return (
        <QueryModal
          title={`${input.label} · ${QUERY_TITLE[purpose] ?? def.label}`}
          purpose={purpose}
          readOnly={disabled}
          value={input.querySql[def.attrKey] ?? saved}
          onChange={(sql) =>
            change({ ...input, querySql: { ...input.querySql, [def.attrKey]: sql } })
          }
          inputBinds={{
            scope,
            itemSection: inputSubcat != null,
            inputs: templateInputs ?? [],
          }}
          openSeq={openSeq}
        />
      );
    }
    default:
      if (def.attrKey === "default_value" && hasStaticOptions(input)) {
        // A fixed default comes from the static options (screens.md → S8, P9zu).
        const many = input.type === "BUTTON" && getAttr(input, "multi_yn")[0] === "Y";
        const options = input.options
          .filter((o) => o.value)
          .map((o) => ({ value: o.value, label: o.label || o.value, title: o.label || o.value }));
        return (
          <Select
            id={id}
            mode={many ? "multiple" : undefined}
            allowClear
            disabled={disabled}
            placeholder="정적 옵션에서 선택"
            value={many ? values : values[0]}
            options={options}
            onChange={(v?: string | string[]) =>
              set(v == null ? [] : Array.isArray(v) ? inOptionOrder(v, input.options) : [v])
            }
          />
        );
      }
      return def.multi ? (
        <Select id={id} mode="tags" disabled={disabled} value={values} onChange={set} />
      ) : (
        <Input
          id={id}
          disabled={disabled}
          value={values[0] ?? ""}
          onChange={(e) => set(e.target.value ? [e.target.value] : [])}
        />
      );
  }
}

/** A plugin Action: the registered plugin, then a field per param it declares
 * (`action_param.<name>`, spec.md → 플러그인 Action). */
function PluginFields({
  input,
  templateInputs,
  onInputChange: change,
  disabled,
}: {
  input: EInput;
  templateInputs: { inputKey: string; label: string }[];
  onInputChange: (next: EInput) => void;
  disabled: boolean;
}) {
  const plugins = useQuery({
    queryKey: ["action-plugins"],
    queryFn: () => apiFetch<ActionPlugin[]>("/admin/action-plugins"),
  });
  const key = getAttr(input, "action_key")[0];
  const plugin = plugins.data?.find((p) => p.key === key);
  const choose = (next?: string) => {
    // Params belong to the plugin: switching plugins drops the old ones, after asking.
    const kept = { ...input, attrs: input.attrs.filter((a) => !a.key.startsWith(PARAM_PREFIX)) };
    const apply = () => change(setAttr(kept, "action_key", next ? [next] : []));
    if (kept.attrs.length === input.attrs.length) return apply();
    Modal.confirm({
      title: "플러그인을 바꾸면 입력한 인자가 지워집니다",
      okText: "바꾸기",
      cancelText: "취소",
      onOk: apply,
    });
  };
  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <Select
        id="attr-action_key"
        allowClear
        disabled={disabled}
        loading={plugins.isLoading}
        value={key}
        placeholder="등록된 플러그인"
        onChange={choose}
        options={(plugins.data ?? []).map((p) => ({
          value: p.key,
          label: p.label,
          title: p.label,
        }))}
      />
      {plugin && plugin.params.length > 0 && (
        <>
          {plugin.params.map((p) => {
            const attrKey = PARAM_PREFIX + p.name;
            const value = getAttr(input, attrKey)[0] ?? "";
            const put = (text: string) => change(setAttr(input, attrKey, text ? [text] : []));
            const none = templateInputs.length === 0;
            return (
              <Form.Item
                key={p.name}
                label={`${p.label}${p.required ? " *" : ""}`}
                htmlFor={`param-${p.name}`}
                style={{ marginBottom: 8 }}
              >
                <Space.Compact style={{ width: "100%" }}>
                  <Input
                    id={`param-${p.name}`}
                    disabled={disabled}
                    value={value}
                    onChange={(e) => put(e.target.value)}
                  />
                  <Dropdown
                    disabled={disabled || none}
                    trigger={["click"]}
                    menu={{
                      items: templateInputs.map((t) => ({
                        key: t.inputKey,
                        label: `${t.label} (${t.inputKey})`,
                      })),
                      onClick: ({ key }) => put(`${value}{{in.${key}}}`),
                    }}
                  >
                    <Tooltip
                      title={
                        none
                          ? "넣을 수 있는 Input이 없습니다 (공통 Section이나 같은 Item Section의 단일 값 Input)"
                          : undefined
                      }
                    >
                      <Button aria-label={`${p.label}에 Input 값 넣기`} disabled={disabled || none}>
                        Input 값 넣기 ▾
                      </Button>
                    </Tooltip>
                  </Dropdown>
                </Space.Compact>
              </Form.Item>
            );
          })}
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            고정 값을 적거나 [Input 값 넣기]로 입력된 값을 쓸 수 있습니다. 예: Text Input &apos;Jira
            프로젝트 키&apos;를 만들고 project_key에 {"{{in.jira_project_key}}"}를 넣습니다.
          </Typography.Text>
        </>
      )}
    </Space>
  );
}

type Option = EInput["options"][number];

/** New options; fixed defaults follow their order and go when no longer listed
 * (screens.md → S8, P9zu). */
function withOptions(input: EInput, options: Option[]): EInput {
  const defaults = getAttr(input, "default_value");
  const next = { ...input, options };
  if (defaults.length === 0) return next;
  const kept = options.map((o) => o.value).filter((v) => defaults.includes(v));
  return setAttr(next, "default_value", [...new Set(kept)]);
}

function OptionsEditor({
  input,
  onInputChange: change,
  disabled,
}: Props & { input: EInput; disabled: boolean }) {
  const setOption = (i: number, patch: Partial<Option>) =>
    change(
      withOptions(
        input,
        input.options.map((o, j) => (j === i ? { ...o, ...patch } : o)),
      ),
    );
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = input.options.map((_, i) => String(i));
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    change(withOptions(input, arrayMove(input.options, Number(active.id), Number(over.id))));
  };
  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <Typography.Text strong>정적 옵션</Typography.Text>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          {input.options.map((o, i) => (
            <OptionRow
              key={i}
              id={ids[i]}
              option={o}
              disabled={disabled}
              onChange={(patch) => setOption(i, patch)}
              onDelete={() =>
                change(
                  withOptions(
                    input,
                    input.options.filter((_, j) => j !== i),
                  ),
                )
              }
            />
          ))}
        </SortableContext>
      </DndContext>
      <Button
        disabled={disabled}
        onClick={() => change({ ...input, options: [...input.options, { value: "", label: "" }] })}
      >
        옵션 추가
      </Button>
    </Space>
  );
}

function OptionRow({
  id,
  option,
  disabled,
  onChange,
  onDelete,
}: {
  id: string;
  option: Option;
  disabled: boolean;
  onChange: (patch: Partial<Option>) => void;
  onDelete: () => void;
}) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition } =
    useSortable({ id, disabled });
  return (
    <div
      ref={setNodeRef}
      data-option-row
      style={{
        display: "flex",
        alignItems: "center",
        gap: 4,
        transform: CSS.Translate.toString(transform),
        transition,
      }}
    >
      {!disabled && (
        <Button
          size="small"
          type="text"
          icon={<HolderOutlined />}
          {...attributes}
          {...listeners}
          ref={setActivatorNodeRef}
          aria-label="옵션 옮기기"
        />
      )}
      <Input
        aria-label="옵션 값"
        placeholder="값"
        value={option.value}
        disabled={disabled}
        onChange={(e) => onChange({ value: e.target.value })}
      />
      <Input
        aria-label="옵션 이름"
        placeholder="표시 이름"
        value={option.label}
        disabled={disabled}
        onChange={(e) => onChange({ label: e.target.value })}
      />
      {!disabled && (
        <Button
          size="small"
          type="text"
          icon={<CloseOutlined />}
          aria-label="옵션 삭제"
          onClick={onDelete}
        />
      )}
    </div>
  );
}
