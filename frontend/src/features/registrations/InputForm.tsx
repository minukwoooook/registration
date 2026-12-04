import { PlusOutlined } from "@ant-design/icons";
import { Button, Checkbox, Input, Modal, Space, Spin, Typography } from "antd";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { ErrorField } from "../../api/client";
import type {
  CopyPreview,
  Form,
  FormInput,
  FormSection,
  ItemRef,
  LinkIssue,
  RuntimeOption,
  SubcatType,
  ValuesPatch,
} from "../../api/types";
import { C, STATE } from "../../app/theme";
import { InputRenderer } from "../../components/InputRenderer";
import { formValuesFor, type Runtime } from "./runtime";
import { ZoneBox } from "./ZoneBox";
import { zonesOf, type Zone } from "./zones";

type Props = {
  form: Form;
  subcatTypes: SubcatType[];
  saving: boolean;
  onSave: (patch: ValuesPatch) => void;
  onDirtyChange?: (dirty: boolean) => void;
  /** Per-cell reasons from the last refused save (400). */
  errors?: ErrorField[];
  saveLabel?: string;
  /** Allow saving with no changes (S4 creates a Registration from its defaults alone). */
  saveUnchanged?: boolean;
  /** Runs option queries, Actions and Block/Label lists. Omitted: nothing runs. */
  runtime?: Runtime;
  /** 값 불러오기: start from these copied values (saved with the COPY source). */
  copy?: CopyPreview;
  /** S8 미리보기: values can be tried but there is nothing to save. */
  preview?: boolean;
  /** Buttons left of the save button (S4 plan steps: [이 System 제외] [나중에 입력]). */
  extraActions?: React.ReactNode;
  /** S5: blocked Link cells link to the predecessor's field, or to its S4 (spec.md → 막힌 Link
   * 안내). The Registration's Project and Revision pick the S4 to open. `toAdd: false` (S5-E
   * popup): no shortcut to S4 for a predecessor not added yet. */
  linkExits?: { projectId: number; revisionId: number | null; toAdd?: boolean };
  /** S5 `?focus=&item=`: open that cell's Item card, scroll to it and highlight it. */
  focus?: { inputKey: string; item: string | null };
};

type Edit = { inputKey: string; item: string | null; values: string[]; source?: "COPY" };

const REASON: Record<string, string> = {
  REGEX_MISMATCH: "Invalid format",
  TOO_LONG: "Too long (max 4,000 bytes)",
  NOT_IN_OPTIONS: "Not one of the options",
  OPTIONS_UNAVAILABLE: "Couldn't check the options",
  MULTI_NOT_ALLOWED: "Choose only one value",
  DUPLICATE_VALUE: "Duplicate value",
  BAD_CHECKBOX_VALUE: "Invalid checkbox value",
  UNKNOWN_ITEM: "Unknown Item",
  UNKNOWN_INPUT: "Unknown Input",
};

/** A System without Inputs: the Registration itself is the point (spec.md → System 정의). */
export const NO_INPUTS = "This System has no inputs. Adding it makes it Registered.";

const keyOf = (inputKey: string, item: string | null) => `${inputKey}\u0000${item ?? ""}`;
const same = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v === b[i]);

// The S4/S5 input form. It tracks changes and saves only the cells that changed (ADR-0017).
export function InputForm({
  form,
  subcatTypes,
  saving,
  onSave,
  onDirtyChange,
  errors,
  saveLabel = "Save",
  saveUnchanged = false,
  runtime,
  copy,
  preview = false,
  extraActions,
  linkExits,
  focus,
}: Props) {
  const saved = useMemo(
    () => new Map(form.values.map((v) => [keyOf(v.inputKey, v.item ?? null), v])),
    [form.values],
  );
  const [edits, setEdits] = useState<Map<string, Edit>>(
    () =>
      new Map(
        (copy?.changes ?? []).map((c) => [
          keyOf(c.inputKey, c.item ?? null),
          { inputKey: c.inputKey, item: c.item ?? null, values: c.values, source: "COPY" },
        ]),
      ),
  );
  const [added, setAdded] = useState<ItemRef[]>(() =>
    (copy?.itemsAdded ?? []).filter(
      (a) => !form.items.some((i) => i.sectionKey === a.sectionKey && i.name === a.name),
    ),
  );
  const [removed, setRemoved] = useState<ItemRef[]>([]);
  const dirty = edits.size > 0 || added.length > 0 || removed.length > 0;
  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);

  const errorOf = new Map(
    (errors ?? []).map((e) => {
      const text = REASON[e.reason] ?? e.reason;
      return [keyOf(e.inputKey ?? "", e.item ?? null), e.detail ? `${text}: ${e.detail}` : text];
    }),
  );
  const linkIssueOf = new Map(
    (form.linkIssues ?? []).map((l) => [keyOf(l.inputKey, l.item ?? null), l]),
  );
  const linkExit = (inp: FormInput, issue?: LinkIssue) => {
    if (!linkExits || !issue || !inp.reuse) return undefined;
    const { systemName, inputKey } = inp.reuse;
    if (issue.predecessorRegistrationId != null) {
      const item = issue.item != null ? `&item=${encodeURIComponent(issue.item)}` : "";
      return {
        label: `Enter in ${systemName} →`,
        to: `/registrations/${issue.predecessorRegistrationId}?focus=${inputKey}${item}`,
      };
    }
    if (linkExits.toAdd === false) return undefined;
    const revision = linkExits.revisionId != null ? `revision=${linkExits.revisionId}&` : "";
    return {
      label: `Add ${systemName} →`,
      to: `/projects/${linkExits.projectId}/systems/new?${revision}system=${issue.predecessorSystemId}`,
    };
  };

  // The focused cell: an Item applies only when the Input is in a Sub Category Section.
  const focusSection = form.sections.find((s) =>
    s.inputs.some((i) => i.inputKey === focus?.inputKey),
  );
  const focusKey =
    focus && focusSection
      ? keyOf(focus.inputKey, focusSection.subcatType == null ? null : focus.item)
      : null;
  const focusRef = useRef<HTMLDivElement>(null);
  const [highlight, setHighlight] = useState(focusKey != null);
  useEffect(() => {
    focusRef.current?.scrollIntoView({ block: "center" });
    const timer = setTimeout(() => setHighlight(false), 2000);
    return () => clearTimeout(timer);
  }, []);
  // Zone counts and Item card states come from the missing list of the last save, as the save
  // banner does (spec.md → 입력 폼); they are hidden where the banner is not shown.
  const showState =
    !preview && form.registration != null && form.registration.status !== "DEACTIVATED";
  const sectionOf = new Map(form.sections.map((s) => [s.sectionKey, s]));
  const commonInput = new Map(
    form.sections.flatMap((s) => (s.subcatType ? [] : s.inputs)).map((i) => [i.inputKey, i]),
  );
  const savedItems = (sectionKey: string) =>
    form.items.filter((i) => i.sectionKey === sectionKey).map((i) => i.name);
  const zoneKey = (z: Zone<FormSection, FormInput>) =>
    z.kind === "item" ? `s:${z.section.sectionKey}` : `g:${z.kind === "group" ? z.name : ""}`;
  const leftIn = (z: Zone<FormSection, FormInput>) =>
    form.missing.reduce((n, m) => {
      const s = sectionOf.get(m.sectionKey);
      if (!s) return n;
      const key = s.subcatType
        ? `s:${s.sectionKey}`
        : `g:${commonInput.get(m.inputKey ?? "")?.inputGroup ?? ""}`;
      if (key !== zoneKey(z)) return n;
      // MIN_ITEMS counts every Item short, as the status engine's missing count does.
      return (
        n + (m.inputKey == null ? Math.max(0, s.minItems - savedItems(s.sectionKey).length) : 1)
      );
    }, 0);
  const itemState = (s: FormSection, item: string) =>
    showState && savedItems(s.sectionKey).includes(item)
      ? form.missing.filter(
          (m) => m.sectionKey === s.sectionKey && m.inputKey != null && m.item === item,
        ).length
      : undefined;
  const valueOf = (inputKey: string, item: string | null) =>
    edits.get(keyOf(inputKey, item))?.values ?? saved.get(keyOf(inputKey, item))?.values ?? [];
  const setValue = (inputKey: string, item: string | null, values: string[]) =>
    setEdits((m) => {
      const next = new Map(m);
      const k = keyOf(inputKey, item);
      if (same(values, saved.get(k)?.values ?? [])) next.delete(k);
      else next.set(k, { inputKey, item, values });
      return next;
    });

  const itemsOf = (s: FormSection) => [
    ...form.items
      .filter((i) => i.sectionKey === s.sectionKey)
      .map((i) => i.name)
      .filter((n) => !removed.some((r) => r.sectionKey === s.sectionKey && r.name === n)),
    ...added.filter((a) => a.sectionKey === s.sectionKey).map((a) => a.name),
  ];
  const addItem = (s: FormSection, name: string) => {
    if (!name || itemsOf(s).includes(name)) return;
    const wasRemoved = removed.some((r) => r.sectionKey === s.sectionKey && r.name === name);
    if (wasRemoved)
      setRemoved((r) => r.filter((x) => !(x.sectionKey === s.sectionKey && x.name === name)));
    else setAdded((a) => [...a, { sectionKey: s.sectionKey, name }]);
  };

  // What the queries see: the values on screen, saved or not.
  const commonKeys = new Set(
    form.sections
      .filter((s) => s.subcatType == null)
      .flatMap((s) => s.inputs.map((i) => i.inputKey)),
  );
  const labelOf = new Map(form.sections.flatMap((s) => s.inputs.map((i) => [i.inputKey, i.label])));
  const formValues = (item: string | null) => formValuesFor(form.sections, valueOf, item);
  const blockedBy = (inp: FormInput, item: string | null) =>
    (inp.dependsOn ?? [])
      .filter((k) => valueOf(k, commonKeys.has(k) ? null : item).length === 0)
      .map((k) => labelOf.get(k) ?? k);
  // Options the server lists when the field opens: an option query or an option API.
  const fetchedOptions = (inp: FormInput) =>
    inp.attrs.some((a) => a.key === "option_source" && ["QUERY", "API"].includes(a.values[0]));
  // The referenced values a fetched list was made for (a change drops the list, spec.md → 입력 폼).
  const optionsKey = (inp: FormInput, item: string | null) =>
    JSON.stringify((inp.dependsOn ?? []).map((k) => valueOf(k, commonKeys.has(k) ? null : item)));
  const hasAction = (inp: FormInput) => inp.attrs.some((a) => a.key === "action_type");
  const removeItem = (s: FormSection, name: string) => {
    const isNew = added.some((a) => a.sectionKey === s.sectionKey && a.name === name);
    if (isNew)
      setAdded((a) => a.filter((x) => !(x.sectionKey === s.sectionKey && x.name === name)));
    else setRemoved((r) => [...r, { sectionKey: s.sectionKey, name }]);
    setEdits((m) => new Map([...m].filter(([, e]) => e.item !== name)));
  };

  const field = (inp: FormInput, item: string | null) => {
    const values = valueOf(inp.inputKey, item);
    const k = keyOf(inp.inputKey, item);
    const reason = errorOf.get(k);
    const focused = k === focusKey;
    return (
      <div
        key={k}
        data-input
        data-focused={focused || undefined}
        ref={focused ? focusRef : undefined}
        style={
          focused && highlight
            ? { outline: `2px solid ${C.warn}`, outlineOffset: 4, borderRadius: 4 }
            : undefined
        }
      >
        <InputRenderer
          input={inp}
          values={values}
          source={edits.has(k) ? (edits.get(k)!.source ?? "USER") : saved.get(k)?.source}
          missing={inp.required && values.length === 0}
          linkIssue={linkIssueOf.get(k)?.detail}
          linkExit={linkExit(inp, linkIssueOf.get(k))}
          onChange={(v) => setValue(inp.inputKey, item, v)}
          blockedBy={runtime ? blockedBy(inp, item) : []}
          loadOptions={
            runtime && fetchedOptions(inp)
              ? () => runtime.options(inp.inputKey, item, formValues(item)).then((r) => r.options)
              : undefined
          }
          optionsKey={optionsKey(inp, item)}
          runAction={
            runtime && hasAction(inp)
              ? () => runtime.action(inp.inputKey, item, formValues(item))
              : undefined
          }
        />
        {reason && <Typography.Text type="danger">{reason}</Typography.Text>}
      </div>
    );
  };

  const zones = zonesOf<FormInput, FormSection>(form.sections, { keepEmpty: false });

  const save = () =>
    onSave({
      changes: [...edits.values()].map((e) => ({
        inputKey: e.inputKey,
        item: e.item,
        values: e.values,
        ...(e.source ? { source: e.source } : {}),
      })),
      itemsAdded: added,
      itemsRemoved: removed,
    });

  // ui/style.md → 입력 폼 시트: one sheet, or with zones a stack of zone cards, then the save row.
  return (
    <div className={zones ? "reg-form-sheet reg-form-sheet-zoned" : "reg-form-sheet"}>
      {form.sections.length === 0 && (
        <Typography.Text type="secondary">{NO_INPUTS}</Typography.Text>
      )}
      {zones ? (
        <div className="reg-zone-cards">
          {zones.map((z) => {
            const s = z.section;
            const subcat = subcatTypes.find((t) => t.typeCode === s.subcatType);
            return (
              <ZoneBox
                key={zoneKey(z)}
                name={z.name}
                extra={
                  <>
                    {showState &&
                      (z.inputs.some((i) => i.required) ||
                        (z.kind === "item" && s.minItems > 0)) && <Left n={leftIn(z)} />}
                  </>
                }
              >
                {z.kind !== "item" ? (
                  <div className="reg-form-fields">{z.inputs.map((i) => field(i, null))}</div>
                ) : (
                  <ItemSection
                    section={s}
                    items={itemsOf(s)}
                    initiallyOpen={s === focusSection && focus?.item ? focus.item : undefined}
                    subcat={subcat}
                    stateOf={(item) => itemState(s, item)}
                    summaryOf={(item) =>
                      s.inputs.flatMap((i) => valueOf(i.inputKey, item)).join(" · ")
                    }
                    field={field}
                    notInList={
                      new Set(
                        form.items
                          .filter((i) => i.sectionKey === s.sectionKey && i.inSourceList === false)
                          .map((i) => i.name),
                      )
                    }
                    loadCandidates={
                      runtime
                        ? () =>
                            runtime
                              .candidates(s.sectionKey, formValues(null))
                              .then((r) => r.candidates)
                        : undefined
                    }
                    onAdd={(name) => addItem(s, name)}
                    onRemove={(name) => removeItem(s, name)}
                  />
                )}
              </ZoneBox>
            );
          })}
        </div>
      ) : (
        <div className="reg-zones">
          {form.sections
            .filter((s) => s.subcatType == null && s.inputs.length > 0)
            .map((s) => (
              <div key={s.sectionKey} className="reg-form-fields">
                {s.inputs.map((i) => field(i, null))}
              </div>
            ))}
        </div>
      )}
      {!preview && (
        <div className="reg-form-actions">
          {extraActions}
          <Button
            type="primary"
            disabled={!dirty && !saveUnchanged}
            loading={saving}
            onClick={save}
          >
            {dirty || saveUnchanged ? saveLabel : "Saved ✓"}
          </Button>
        </div>
      )}
    </div>
  );
}

const pill = (missing: number): React.CSSProperties => ({
  display: "inline-flex",
  alignItems: "center",
  height: 22,
  padding: "0 8px",
  borderRadius: 11,
  fontSize: 12,
  fontWeight: 500,
  whiteSpace: "nowrap",
  ...(missing
    ? { background: C.incBg, color: C.incText, border: `1px solid ${C.incLine}` }
    : { background: C.primary, color: "#fff" }),
});

/** A zone head's remaining required count of the last save: "필수 N개 남음" or ✓. */
function Left({ n }: { n: number }) {
  return n > 0 ? (
    <span style={{ fontSize: 12, color: STATE.need.fg, whiteSpace: "nowrap" }}>
      {`${n} required left`}
    </span>
  ) : (
    <span aria-label="All required fields filled" style={{ fontSize: 12, color: C.muted }}>
      ✓
    </span>
  );
}

/** What a User Defined Section calls its Items (spec.md → Section 정의). */
const itemLabelOf = (s: Pick<FormSection, "itemLabel">) => s.itemLabel ?? "Item";

/** The User Defined add area: label, guidance, name and [+ <명칭> 추가] (spec.md → 입력 폼).
 * `disabled` draws its look only (S8 form editor). */
export function ItemAdder({
  section,
  taken = [],
  onAdd,
  disabled = false,
}: {
  section: Pick<FormSection, "itemLabel" | "itemDescription" | "itemPlaceholder">;
  taken?: string[];
  onAdd?: (name: string) => void;
  disabled?: boolean;
}) {
  const [name, setName] = useState("");
  const id = useId();
  const label = itemLabelOf(section);
  const trimmed = name.trim();
  const duplicate = trimmed !== "" && taken.includes(trimmed);
  const add = () => {
    if (!trimmed || duplicate) return;
    onAdd?.(trimmed);
    setName("");
  };
  return (
    <div>
      <label
        htmlFor={`${id}-name`}
        style={{ display: "block", fontSize: 12, fontWeight: 600, color: C.textStrong }}
      >
        {`${label} name`}
      </label>
      {section.itemDescription && (
        <div
          id={`${id}-guide`}
          style={{ marginTop: 6, fontSize: 12, color: C.textSub, whiteSpace: "pre-wrap" }}
        >
          {section.itemDescription}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <Input
          id={`${id}-name`}
          value={name}
          disabled={disabled}
          placeholder={section.itemPlaceholder ?? `${label} name`}
          autoComplete="off"
          status={duplicate ? "error" : undefined}
          aria-invalid={duplicate}
          aria-describedby={
            [section.itemDescription && `${id}-guide`, duplicate && `${id}-error`]
              .filter(Boolean)
              .join(" ") || undefined
          }
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            // An Enter that ends a Korean composition is not an add.
            if (e.key !== "Enter" || e.nativeEvent.isComposing || e.keyCode === 229) return;
            e.preventDefault();
            add();
          }}
        />
        <Button
          aria-label={`Add ${label}`}
          icon={<PlusOutlined />}
          disabled={disabled || !trimmed || duplicate}
          onClick={add}
        >
          {`Add ${label}`}
        </Button>
      </div>
      {duplicate && (
        <Typography.Text id={`${id}-error`} type="danger" style={{ fontSize: 12 }}>
          That name is already added. Enter a different one.
        </Typography.Text>
      )}
    </div>
  );
}

/** One Item zone's body: count, add or pick, and the Item cards. Also the S8 preview's User
 * Defined zone before a sample is chosen (P9zq). */
export function ItemSection({
  section,
  items,
  initiallyOpen,
  subcat,
  stateOf,
  summaryOf,
  field,
  notInList,
  loadCandidates,
  onAdd,
  onRemove,
}: {
  section: FormSection;
  items: string[];
  /** The Item card open at first (the focused cell's). */
  initiallyOpen?: string;
  subcat?: SubcatType;
  /** Missing count of a saved Item as of the last save; undefined: no state shown. */
  stateOf: (item: string) => number | undefined;
  summaryOf: (item: string) => string;
  field: (inp: FormInput, item: string | null) => React.ReactNode;
  /** Block/Label Items no longer in the list query result (kept, with a warning). */
  notInList: Set<string>;
  loadCandidates?: () => Promise<RuntimeOption[]>;
  onAdd: (name: string) => void;
  onRemove: (name: string) => void;
}) {
  const typeName = subcat?.typeName ?? section.subcatType ?? "";
  const userDefined = subcat?.userDefined === true;
  const label = itemLabelOf(section);
  const [open, setOpen] = useState<Set<string>>(
    () => new Set(initiallyOpen ? [initiallyOpen] : []),
  );
  const toggle = (item: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(item)) next.delete(item);
      else next.add(item);
      return next;
    });
  // A new User Defined card opens and takes the focus on its first Input.
  // A new object per add, so adding a removed name again focuses again.
  const [justAdded, setJustAdded] = useState<{ name: string }>();
  const newCard = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (justAdded)
      newCard.current?.querySelector<HTMLElement>(".reg-form-fields input, textarea")?.focus();
  }, [justAdded]);
  const add = (name: string) => {
    onAdd(name);
    setOpen((s) => new Set(s).add(name));
    setJustAdded({ name });
  };
  const short = section.minItems - items.length;
  const count = (
    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
      {`At least ${section.minItems} · ${items.length} ${label}`}
    </Typography.Text>
  );
  // Drawn inside its zone, whose head carries the name and the remaining count.
  return (
    <Space orientation="vertical" size={10} style={{ width: "100%" }}>
      {userDefined ? (
        <>
          <ItemAdder section={section} taken={items} onAdd={add} />
          <div style={{ borderTop: `1px solid ${C.lineSoft}`, paddingTop: 12 }}>{count}</div>
        </>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {count}
          <span style={{ flexGrow: 1 }} />
          {subcat && (
            <CandidatePicker
              typeName={typeName}
              chosen={items}
              load={loadCandidates}
              onAdd={(names) => names.forEach(onAdd)}
            />
          )}
        </div>
      )}
      {userDefined && items.length === 0 && (
        <div
          style={{
            textAlign: "center",
            padding: "24px 12px",
            border: `1px dashed ${C.control}`,
            borderRadius: 7,
            background: C.headBg,
          }}
        >
          <div style={{ fontSize: 13, color: C.textSub }}>{`No ${label} yet`}</div>
          <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>
            Type a name above to add one
          </div>
        </div>
      )}
      {short > 0 && (
        <span style={{ fontSize: 12, color: STATE.need.fg }}>
          {`Add at least ${section.minItems} ${label}`}
        </span>
      )}
      {items.map((item) => {
        const missing = stateOf(item);
        const expanded = open.has(item);
        return (
          <div
            key={item}
            ref={item === justAdded?.name ? newCard : undefined}
            data-item
            style={{
              border: `1px solid ${expanded ? C.primary : C.line}`,
              borderRadius: 6,
              padding: expanded ? "12px 14px" : "10px 14px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => toggle(item)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  flexGrow: 1,
                  minWidth: 0,
                  padding: 0,
                  border: "none",
                  background: "none",
                  font: "inherit",
                  color: "inherit",
                  textAlign: "left",
                  cursor: "pointer",
                }}
              >
                <span aria-hidden>{expanded ? "▼" : "▶"}</span>
                <b>{item}</b>
                {notInList.has(item) && <span style={WARN_PILL}>Not in list</span>}
                {missing != null && (
                  <span style={pill(missing)}>{missing ? `${missing} to fill` : "Done"}</span>
                )}
                {!expanded && (
                  <span
                    style={{
                      color: C.muted,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {summaryOf(item)}
                  </span>
                )}
              </button>
              <Button
                type="text"
                size="small"
                style={{ color: C.primary }}
                aria-label={`Remove ${item}`}
                onClick={() => onRemove(item)}
              >
                Remove
              </Button>
            </div>
            {expanded && (
              <div className="reg-form-fields" style={{ marginTop: 12 }}>
                {section.inputs.map((i) => field(i, item))}
              </div>
            )}
          </div>
        );
      })}
    </Space>
  );
}

const WARN_PILL: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  height: 22,
  padding: "0 8px",
  borderRadius: 11,
  fontSize: 12,
  fontWeight: 700,
  whiteSpace: "nowrap",
  background: "#fff",
  color: C.incText,
  border: `1.5px solid ${C.warn}`,
};

/** [+ Block 선택]: pick Items from the list query result of this Project/Revision. */
function CandidatePicker({
  typeName,
  chosen,
  load,
  onAdd,
}: {
  typeName: string;
  chosen: string[];
  load?: () => Promise<RuntimeOption[]>;
  onAdd: (names: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [candidates, setCandidates] = useState<RuntimeOption[]>();
  const [error, setError] = useState<string>();
  const [picked, setPicked] = useState<string[]>([]);
  const start = async () => {
    setOpen(true);
    setPicked([]);
    setCandidates(undefined);
    setError(undefined);
    try {
      setCandidates(await load!());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load the list");
    }
  };
  return (
    <>
      <Button size="small" disabled={!load} onClick={start}>
        {`+ Choose ${typeName}`}
      </Button>
      <Modal
        open={open}
        title={`Choose ${typeName}`}
        okText="Add"
        cancelText="Cancel"
        okButtonProps={{ disabled: picked.length === 0 }}
        onCancel={() => setOpen(false)}
        onOk={() => {
          onAdd(picked);
          setOpen(false);
        }}
      >
        {error ? (
          <Typography.Text type="danger">{error}</Typography.Text>
        ) : !candidates ? (
          <Spin />
        ) : candidates.length === 0 ? (
          <Typography.Text type="secondary">The list is empty</Typography.Text>
        ) : (
          <Checkbox.Group
            style={{ display: "flex", flexDirection: "column", gap: 6 }}
            value={[...chosen, ...picked]}
            onChange={(v) => setPicked((v as string[]).filter((n) => !chosen.includes(n)))}
            options={candidates.map((c) => ({
              value: c.value,
              label: c.label,
              disabled: chosen.includes(c.value),
            }))}
          />
        )}
      </Modal>
    </>
  );
}
