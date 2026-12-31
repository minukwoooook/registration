import { SearchOutlined } from "@ant-design/icons";
import { Button, Checkbox, Input, Modal, Radio, Select, Space, Spin, Tag, Typography } from "antd";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import type { ActionResult, InputDef, RuntimeOption } from "../api/types";
import { C } from "../app/theme";
import { inOptionOrder } from "./optionOrder";
import { SourceBadge } from "./SourceBadge";

const attr = (input: InputDef, key: string) => input.attrs.find((a) => a.key === key)?.values ?? [];

type Props = {
  input: InputDef;
  /** Current values of the cell. Omitted: S8 preview (static defaults shown). */
  values?: string[];
  /** Given: the field is editable (S4/S5 input form). */
  onChange?: (values: string[]) => void;
  /** VALUE_SOURCE of the saved cell (DEFAULT shows the 기본값 badge). */
  source?: string | null;
  missing?: boolean;
  /** Labels of the referenced Inputs that are still empty: the query or Action waits. */
  blockedBy?: string[];
  /** Runs the option query or option API with the screen's current values. */
  loadOptions?: () => Promise<RuntimeOption[]>;
  /** The referenced values the list depends on: when it changes, a fetched list is dropped. */
  optionsKey?: string;
  /** Runs the Checkbox Action with the screen's current values. */
  runAction?: () => Promise<ActionResult>;
  /** A Link Input whose predecessor gives no value: PRED_EMPTY / PRED_DEACTIVATED. */
  linkIssue?: string | null;
  /** Where to fix that: the predecessor's field or its S4 (spec.md → 막힌 Link 안내). */
  linkExit?: { label: string; to: string };
  /** S8 preview: the field needs a sample Project to try; it is disabled with this reason. */
  unavailable?: string;
};

/** The status the S8 preview's runAction gives for a plugin Action: checked, not verified. */
export const NOT_CHECKED_IN_PREVIEW = "SKIPPED";

const LINK_ISSUE: Record<string, string> = {
  PRED_EMPTY: "Predecessor value missing · Fill it in the predecessor System",
  PRED_DEACTIVATED: "Predecessor deactivated · Link broken",
};

// One Input as the PM sees it. In the S8 preview without a sample it shows static defaults and
// can be tried there (Text, static options, Checkboxes), without saving anything; a field that
// needs a sample is `unavailable` (screens.md → 미리보기). In the input form it edits the cell.
// Query options and Checkbox Actions run through loadOptions / runAction with the values on
// screen, saved or not (spec.md → 바인드 변수).
export function InputRenderer(props: Props) {
  const [tried, setTried] = useState<string[]>();
  const tryable = props.onChange === undefined && props.unavailable === undefined;
  if (!tryable) return <Field {...props} />;
  const { input } = props;
  const staticDefaults =
    attr(input, "default_source")[0] === "STATIC" ? attr(input, "default_value") : [];
  return (
    <Field
      {...props}
      values={tried ?? staticDefaults}
      source={tried === undefined && staticDefaults.length > 0 ? "DEFAULT" : null}
      onChange={setTried}
    />
  );
}

function Field({
  input,
  values,
  onChange,
  source,
  missing,
  blockedBy = [],
  loadOptions,
  optionsKey,
  runAction,
  linkIssue,
  linkExit,
  unavailable,
}: Props) {
  const id = useId();
  const off = unavailable !== undefined;
  const editing = onChange !== undefined;
  // A Link follows its predecessor: shown, never edited (spec.md → Link / Prefill).
  const link = input.reuse?.mode === "LINK" ? input.reuse : null;
  const staticDefaults =
    attr(input, "default_source")[0] === "STATIC" ? attr(input, "default_value") : [];
  const shown = values ?? staticDefaults;
  const isDefault = editing ? source === "DEFAULT" : staticDefaults.length > 0;
  // Options the server lists (an option query or an option API, spec.md → 옵션 API).
  const fromQuery = ["QUERY", "API"].includes(attr(input, "option_source")[0]);
  const multi = attr(input, "multi_yn")[0] === "Y";
  const options = input.options.map((o) => ({ value: o.value, label: o.label, title: o.label }));
  const set = (v: string[]) => onChange?.(v);
  const blocked = editing && blockedBy.length > 0;

  const status = missing ? ("warning" as const) : undefined;
  const label = (
    <Space size={6}>
      {input.type !== "CHECKBOX" && (
        <label htmlFor={id} className="reg-label">
          {input.label}
          {input.required && <span style={{ color: C.required, marginLeft: 4 }}>*</span>}
        </label>
      )}
      {isDefault && <SourceBadge kind="default" />}
      {link && <SourceBadge kind="link" from={link.systemName ?? link.systemCode} />}
    </Space>
  );

  let control;
  if (link && editing) {
    control = (
      <Input
        id={id}
        readOnly
        value={shown.join(", ")}
        style={{ background: C.roBg, borderStyle: "dashed", color: C.muted }}
      />
    );
  } else if (input.type === "TEXT") {
    control = (
      <Input
        id={id}
        value={shown[0] ?? ""}
        readOnly={!editing}
        disabled={off || undefined /* undefined: the form's disabled state still applies */}
        status={status}
        placeholder={missing ? "Required" : undefined}
        onChange={(e) => set(e.target.value ? [e.target.value] : [])}
      />
    );
  } else if (input.type === "CHECKBOX") {
    control = (
      <ActionCheckbox
        input={input}
        checked={shown[0] === "Y"}
        disabled={blocked || off}
        onChange={editing ? set : undefined}
        runAction={runAction}
      />
    );
  } else if (fromQuery && editing && input.type === "DROPDOWN") {
    control = (
      <QueryDropdown
        id={id}
        multi={multi}
        values={shown}
        disabled={blocked}
        status={status}
        onChange={set}
        loadOptions={loadOptions}
        optionsKey={optionsKey}
      />
    );
  } else if (fromQuery && editing) {
    control = (
      <ListButton
        input={input}
        multi={multi}
        values={shown}
        disabled={blocked}
        onChange={set}
        loadOptions={loadOptions}
        optionsKey={optionsKey}
      />
    );
  } else if (input.type === "BUTTON" && editing) {
    // A static Button is picked in the same dialog (screens.md → S5).
    control = (
      <ListButton
        input={input}
        multi={multi}
        values={shown}
        disabled={off}
        // Static options set the saved order (spec.md → 다중 선택 값의 순서).
        onChange={(v) => set(inOptionOrder(v, input.options))}
        staticOptions={input.options}
      />
    );
  } else if (input.type === "DROPDOWN" || editing) {
    control = (
      <Select
        id={id}
        style={{ width: "100%" }}
        mode={multi ? "multiple" : undefined}
        allowClear={editing}
        open={editing ? undefined : false}
        disabled={off || undefined}
        status={status}
        value={multi ? shown : shown[0]}
        placeholder={fromQuery ? "Choose from query results" : missing ? "Required" : "Select"}
        options={options}
        {...SEARCH}
        onChange={(v?: string | string[]) =>
          // Static options set the saved order (spec.md → 다중 선택 값의 순서).
          set(v == null ? [] : Array.isArray(v) ? inOptionOrder(v, input.options) : [v])
        }
      />
    );
  } else {
    // BUTTON preview in S8
    control = (
      <Space wrap>
        <Button disabled={off || undefined}>Choose from list</Button>
        {multi && <Typography.Text type="secondary">(multiple)</Typography.Text>}
        {fromQuery && <Typography.Text type="secondary">Choose from query results</Typography.Text>}
        {shown.map((v) => (
          <Tag key={v}>{input.options.find((o) => o.value === v)?.label ?? v}</Tag>
        ))}
      </Space>
    );
  }

  return (
    <Space orientation="vertical" size={4} style={{ width: "100%" }}>
      {label}
      {control}
      {link && editing && linkIssue && (
        <Typography.Text style={{ color: C.incText, fontSize: 12 }}>
          {LINK_ISSUE[linkIssue] ?? linkIssue}
          {linkExit && (
            <>
              {" "}
              <Link to={linkExit.to}>{linkExit.label}</Link>
            </>
          )}
        </Typography.Text>
      )}
      {blocked && (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {`Enter ${blockedBy.join(", ")} first`}
        </Typography.Text>
      )}
      {off && (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {unavailable}
        </Typography.Text>
      )}
      {input.description && (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {input.description}
        </Typography.Text>
      )}
    </Space>
  );
}

/** Typing in a Dropdown narrows its list to the labels that contain the text, ignoring case
 * (spec.md → 입력 폼 → 목록에서 고르는 칸). */
const SEARCH = {
  showSearch: {
    filterOption: (text: string, option?: { label?: unknown }) =>
      String(option?.label ?? "")
        .toLowerCase()
        .includes(text.toLowerCase()),
  },
};

/** Loads the options when asked; a failure shows as a message, not as an empty list. The list
 * belongs to the referenced values it was asked with (`key`): a later request wins over an
 * earlier one that answers late, and a changed reference or a failure leaves no list to pick
 * from (spec.md → 입력 폼 → 목록에서 고르는 칸). */
function useOptions(loadOptions?: () => Promise<RuntimeOption[]>, key = "") {
  const [got, setGot] = useState<{ key: string; options?: RuntimeOption[]; error?: string }>({
    key,
  });
  const [loading, setLoading] = useState(false);
  const latest = useRef(0);
  const current = useRef(key);
  useEffect(() => {
    current.current = key;
  }, [key]);
  const mine = got.key === key;
  const options = mine ? got.options : undefined;
  const error = mine ? got.error : undefined;
  const load = async () => {
    if (!loadOptions) return undefined;
    const request = ++latest.current;
    setLoading(true);
    setGot({ key });
    try {
      const list = await loadOptions();
      if (request !== latest.current) return undefined; // a newer request owns the list
      if (current.current !== key) return undefined; // asked before a referenced value changed
      setGot({ key, options: list });
      return list;
    } catch (e) {
      if (request !== latest.current) return undefined;
      setGot({ key, error: e instanceof Error ? e.message : "Couldn't load the list" });
      return undefined;
    } finally {
      if (request === latest.current) setLoading(false);
    }
  };
  return { options, loading, error, load };
}

function QueryDropdown({
  id,
  multi,
  values,
  disabled,
  status,
  onChange,
  loadOptions,
  optionsKey,
}: {
  id: string;
  multi: boolean;
  values: string[];
  disabled: boolean;
  status?: "warning";
  onChange: (values: string[]) => void;
  loadOptions?: () => Promise<RuntimeOption[]>;
  optionsKey?: string;
}) {
  const q = useOptions(loadOptions, optionsKey);
  // Until the list is loaded, the saved value is shown as it is.
  const options = (q.options ?? values.map((v) => ({ value: v, label: v }))).map((o) => ({
    ...o,
    title: o.label,
  }));
  return (
    <>
      <Select
        id={id}
        style={{ width: "100%" }}
        allowClear
        disabled={disabled}
        status={status}
        mode={multi ? "multiple" : undefined}
        value={multi ? values : values[0]}
        placeholder="Choose from list"
        loading={q.loading}
        notFoundContent={q.loading ? <Spin size="small" /> : "No options"}
        options={options}
        {...SEARCH}
        onOpenChange={(open) => open && q.load()}
        // A fetched list keeps the chosen order (spec.md → 다중 선택 값의 순서).
        onChange={(v?: string | string[]) => onChange(v == null ? [] : Array.isArray(v) ? v : [v])}
      />
      {q.error && <Typography.Text type="danger">{q.error}</Typography.Text>}
    </>
  );
}

/** A Button: [Look up] opens a dialog to pick from the list, the static options or the ones
 * the server lists when it opens. */
function ListButton({
  input,
  multi,
  values,
  disabled,
  onChange,
  loadOptions,
  optionsKey,
  staticOptions,
}: {
  input: InputDef;
  multi: boolean;
  values: string[];
  disabled: boolean;
  onChange: (values: string[]) => void;
  loadOptions?: () => Promise<RuntimeOption[]>;
  optionsKey?: string;
  staticOptions?: RuntimeOption[];
}) {
  const q = useOptions(loadOptions, optionsKey);
  const list = staticOptions ?? q.options ?? [];
  const [picking, setPicking] = useState<string[]>();
  const open = async () => {
    if (staticOptions || (await q.load())) setPicking(values);
  };
  return (
    <Space wrap>
      {/* The chosen values are seen in the dialog, not listed beside the button. */}
      <Button
        icon={<SearchOutlined />}
        aria-label={`Look up ${input.label}`}
        disabled={disabled}
        loading={q.loading}
        onClick={open}
      >
        Look up
      </Button>
      {q.error && <Typography.Text type="danger">{q.error}</Typography.Text>}
      <Modal
        open={picking !== undefined}
        title={input.label}
        okText="Select"
        cancelText="Cancel"
        onCancel={() => setPicking(undefined)}
        onOk={() => {
          onChange(picking ?? []);
          setPicking(undefined);
        }}
      >
        {list.length === 0 ? (
          <Typography.Text type="secondary">No options</Typography.Text>
        ) : multi ? (
          <Checkbox.Group
            style={{ display: "flex", flexDirection: "column", gap: 6 }}
            value={picking}
            onChange={(v) => setPicking(v as string[])}
            options={list.map((o) => ({ value: o.value, label: o.label }))}
          />
        ) : (
          <Radio.Group
            style={{ display: "flex", flexDirection: "column", gap: 6 }}
            value={picking?.[0]}
            onChange={(e) => setPicking([e.target.value])}
            options={list.map((o) => ({ value: o.value, label: o.label }))}
          />
        )}
      </Modal>
    </Space>
  );
}

/** A Checkbox whose Action runs when it is checked; FAIL or an error keeps it unchecked. */
function ActionCheckbox({
  input,
  checked,
  disabled,
  onChange,
  runAction,
}: {
  input: InputDef;
  checked: boolean;
  disabled: boolean;
  onChange?: (values: string[]) => void;
  runAction?: () => Promise<ActionResult>;
}) {
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<string>();
  const [note, setNote] = useState<string>();
  const hasAction = attr(input, "action_type").length > 0;
  const toggle = async (on: boolean) => {
    if (!onChange) return;
    setMessage(undefined);
    setNote(undefined);
    if (!on || !runAction) {
      onChange(on ? ["Y"] : []);
      return;
    }
    setRunning(true);
    try {
      const r = await runAction();
      if (r.status === "OK") onChange(["Y"]);
      else if (r.status === NOT_CHECKED_IN_PREVIEW) {
        onChange(["Y"]);
        setNote("Not checked in preview");
      } else setMessage(r.message || "Check failed");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Check failed");
    } finally {
      setRunning(false);
    }
  };
  return (
    <Space orientation="vertical" size={2}>
      <Space>
        <Checkbox
          checked={checked}
          disabled={disabled || running}
          onChange={(e) => toggle(e.target.checked)}
        >
          {input.label}
          {input.required && " *"}
        </Checkbox>
        {running && <Spin size="small" />}
        {hasAction && <Typography.Text type="secondary">Ticking this runs a check</Typography.Text>}
      </Space>
      {message && <Typography.Text type="danger">{message}</Typography.Text>}
      {note && <Typography.Text type="secondary">{note}</Typography.Text>}
    </Space>
  );
}
