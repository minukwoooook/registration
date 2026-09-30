import { Alert, Button, Card, Input, Space, Typography } from "antd";
import { useEffect, useMemo, useState } from "react";
import type { ErrorField } from "../../api/client";
import type {
  Form,
  FormInput,
  FormSection,
  ItemRef,
  SubcatType,
  ValuesPatch,
} from "../../api/types";
import { C } from "../../app/theme";
import { InputRenderer } from "../../components/InputRenderer";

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
};

const REASON: Record<string, string> = {
  REGEX_MISMATCH: "형식이 맞지 않습니다",
  TOO_LONG: "4000바이트를 넘습니다",
  NOT_IN_OPTIONS: "목록에 없는 값입니다",
  MULTI_NOT_ALLOWED: "값을 하나만 고를 수 있습니다",
  DUPLICATE_VALUE: "같은 값이 두 번 있습니다",
  BAD_CHECKBOX_VALUE: "체크 값이 올바르지 않습니다",
  UNKNOWN_ITEM: "없는 Item입니다",
  UNKNOWN_INPUT: "없는 입력입니다",
};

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
  saveLabel = "저장",
  saveUnchanged = false,
}: Props) {
  const saved = useMemo(
    () => new Map(form.values.map((v) => [keyOf(v.inputKey, v.item ?? null), v])),
    [form.values],
  );
  const [edits, setEdits] = useState<
    Map<string, { inputKey: string; item: string | null; values: string[] }>
  >(new Map());
  const [added, setAdded] = useState<ItemRef[]>([]);
  const [removed, setRemoved] = useState<ItemRef[]>([]);
  const dirty = edits.size > 0 || added.length > 0 || removed.length > 0;
  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);

  const errorOf = new Map(
    (errors ?? []).map((e) => [keyOf(e.inputKey ?? "", e.item ?? null), e.reason]),
  );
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
    return (
      <div key={k} data-input>
        <InputRenderer
          input={inp}
          values={values}
          source={edits.has(k) ? "USER" : saved.get(k)?.source}
          missing={inp.required && values.length === 0}
          onChange={(v) => setValue(inp.inputKey, item, v)}
        />
        {reason && <Typography.Text type="danger">{REASON[reason] ?? reason}</Typography.Text>}
      </div>
    );
  };

  const save = () =>
    onSave({
      changes: [...edits.values()].map((e) => ({
        inputKey: e.inputKey,
        item: e.item,
        values: e.values,
      })),
      itemsAdded: added,
      itemsRemoved: removed,
    });

  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      {form.sections.map((s) =>
        s.subcatType == null ? (
          <Card key={s.sectionKey} size="small" styles={{ body: { padding: "16px 20px" } }}>
            <div style={GRID}>{s.inputs.map((i) => field(i, null))}</div>
          </Card>
        ) : (
          <ItemSection
            key={s.sectionKey}
            section={s}
            items={itemsOf(s)}
            subcat={subcatTypes.find((t) => t.typeCode === s.subcatType)}
            missingIn={(item) =>
              s.inputs.filter((i) => i.required && valueOf(i.inputKey, item).length === 0).length
            }
            summaryOf={(item) => s.inputs.flatMap((i) => valueOf(i.inputKey, item)).join(" · ")}
            field={field}
            onAdd={(name) => addItem(s, name)}
            onRemove={(name) => removeItem(s, name)}
          />
        ),
      )}
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <Button type="primary" disabled={!dirty && !saveUnchanged} loading={saving} onClick={save}>
          {saveLabel}
        </Button>
      </div>
    </Space>
  );
}

const GRID: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
  gap: 16,
};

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

function ItemSection({
  section,
  items,
  subcat,
  missingIn,
  summaryOf,
  field,
  onAdd,
  onRemove,
}: {
  section: FormSection;
  items: string[];
  subcat?: SubcatType;
  missingIn: (item: string) => number;
  summaryOf: (item: string) => string;
  field: (inp: FormInput, item: string | null) => React.ReactNode;
  onAdd: (name: string) => void;
  onRemove: (name: string) => void;
}) {
  const [name, setName] = useState("");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (item: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(item)) next.delete(item);
      else next.add(item);
      return next;
    });
  const short = section.minItems - items.length;
  return (
    <Card size="small" styles={{ body: { padding: "16px 20px" } }}>
      <Space orientation="vertical" size={10} style={{ width: "100%" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Typography.Title level={2} style={{ margin: 0, fontSize: 15 }}>
            {section.name}
          </Typography.Title>
          <Typography.Text type="secondary">
            {`${subcat?.typeName ?? section.subcatType} · 최소 ${section.minItems}개 · Item ${items.length}개`}
          </Typography.Text>
          <span style={{ flexGrow: 1 }} />
          {subcat?.userDefined && (
            <Space.Compact>
              <Input
                size="small"
                aria-label={`${section.name} Item 이름`}
                placeholder="Item 이름"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Button
                size="small"
                onClick={() => {
                  onAdd(name.trim());
                  setName("");
                }}
              >
                Item 추가
              </Button>
            </Space.Compact>
          )}
        </div>
        {short > 0 && (
          <Alert type="warning" showIcon message={`Item이 ${section.minItems}개 이상 필요합니다`} />
        )}
        {items.map((item) => {
          const missing = missingIn(item);
          const expanded = open.has(item);
          return (
            <div
              key={item}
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
                  <span style={pill(missing)}>
                    {missing ? `입력 필요 ${missing}` : "입력 완료"}
                  </span>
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
                  aria-label={`${item} 삭제`}
                  onClick={() => onRemove(item)}
                >
                  삭제
                </Button>
              </div>
              {expanded && (
                <div style={{ ...GRID, marginTop: 12 }}>
                  {section.inputs.map((i) => field(i, item))}
                </div>
              )}
            </div>
          );
        })}
        {!subcat?.userDefined && (
          <Typography.Text type="secondary">
            목록에서 고르는 기능은 다음 단계(P5)에서 제공합니다
          </Typography.Text>
        )}
      </Space>
    </Card>
  );
}
