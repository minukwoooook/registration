import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AppstoreOutlined,
  ArrowRightOutlined,
  EyeOutlined,
  HolderOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { Button, Drawer, Modal, Segmented, Space, Spin, Tag, message } from "antd";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ApiError, apiFetch, type ErrorField } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type {
  ActionPlugin,
  OptionApis,
  AdminQuery,
  Change,
  Definition,
  Dependents,
  DraftWarning,
  Lookups,
  PredecessorList,
  PublishResult,
  Scope,
  SystemInfo,
  VersionDefinition,
} from "../../api/types";
import { C } from "../../app/theme";
import { zonesOf } from "../registrations/zones";
import { FormCanvas } from "./FormCanvas";
import { AddDialog } from "./AddDialog";
import { DraftBar } from "./DraftBar";
import { PreviewPane } from "./PreviewPane";
import { PropertyPanel, type LinkSource } from "./PropertyPanel";
import {
  QUERY_ATTR_PURPOSE,
  addGroup,
  addInput,
  addSection,
  emptyGroups,
  fixedKeysOf,
  fromDefinition,
  getAttr,
  queriesToSave,
  groupNodeId,
  moveGroup,
  moveInput,
  moveSection,
  removeGroup,
  renameGroup,
  setInputGroup,
  zoneNameError,
  rekeyInput,
  rekeySection,
  relabelInput,
  removeInput,
  removeSection,
  ITEM_GUIDE_KEYS,
  renameSection,
  setAttr,
  templateCandidates,
  toDefinition,
  updateInput,
  updateSection,
  type EditorState,
  type EInput,
  type ESection,
  type InputTarget,
} from "./definitionModel";
import { changeLabel, violationLabel, violationTitle, warningLabel } from "./labels";
import { NextStep } from "./NextStep";
import { PublishReview } from "./PublishReview";
import { draftProblems, publishCounts } from "./reviewModel";
import { cardSummary, violationArea, type SettingArea } from "./settingSummary";
import { useCompactEditor } from "./useCompactEditor";

type Props = {
  system: SystemInfo;
  /** After a version is published (the page moves to the versions tab). */
  onPublished: (versionNo: number) => void;
  /** After a Draft is created or discarded (the page reloads the System). */
  onChanged: () => void;
  /** Whether the editor has unsaved changes (the page marks the tab and guards leaving). */
  onDirtyChange?: (dirty: boolean) => void;
  /** The basic info tab has unsaved edits (the review dialog says they are not published). */
  basicDirty?: boolean;
  /** Go to the basic info tab (the review dialog's [수정]). */
  onGoBasic?: () => void;
  /** Show the published version's preview (버전 탭 → [발행한 폼 확인]); cleared by onPreviewShown. */
  previewPublished?: boolean;
  onPreviewShown?: () => void;
};

const draftKey = (id: number) => ["admin", "draft", id];

/** The Inputs of each predecessor's latest published version: what an Input may link to. */
function useLinkSources(systemId: number): LinkSource[] | undefined {
  const preds = useQuery({
    queryKey: ["admin", "predecessors", systemId],
    queryFn: () => apiFetch<PredecessorList>(`/admin/systems/${systemId}/predecessors`),
  });
  const systems = useQuery({
    queryKey: ["admin", "systems"],
    queryFn: () => apiFetch<SystemInfo[]>("/admin/systems"),
  });
  const list = preds.data?.predecessors ?? [];
  const versionOf = (id: number) => systems.data?.find((s) => s.id === id)?.latestVersionId;
  const versions = useQueries({
    queries: list.map((p) => ({
      queryKey: ["admin", "version", versionOf(p.systemId)],
      queryFn: () => apiFetch<VersionDefinition>(`/admin/versions/${versionOf(p.systemId)}`),
      enabled: versionOf(p.systemId) != null,
    })),
  });
  if (!preds.data || !systems.data) return undefined;
  return list.map((p, n) => ({
    systemCode: p.systemCode,
    systemName: p.systemName,
    scope: p.scope as Scope,
    published: versionOf(p.systemId) != null,
    inputs: (versions[n]?.data?.sections ?? []).flatMap((s) =>
      s.inputs.map((i) => ({
        inputKey: i.inputKey,
        label: i.label,
        type: i.type,
        multi: getAttr(i, "multi_yn")[0] === "Y",
        subcatType: s.subcatType ?? null,
        required: i.required ?? false,
      })),
    ),
  }));
}

// S8 → 입력 정의: Draft editor, or the latest published version read-only (labels editable).
export function InputsTab({
  system,
  onPublished,
  onChanged,
  onDirtyChange,
  basicDirty,
  onGoBasic,
  previewPublished,
  onPreviewShown,
}: Props) {
  const qc = useQueryClient();
  const [view, setView] = useState<"draft" | "published">("draft");
  const [editorDirty, setEditorDirty] = useState(false);
  useEffect(() => onDirtyChange?.(editorDirty), [editorDirty, onDirtyChange]);
  const lookups = useLookups();
  const linkSources = useLinkSources(system.id);
  const dependents = useQuery({
    queryKey: ["admin", "dependents", system.id],
    queryFn: () => apiFetch<Dependents>(`/admin/systems/${system.id}/dependents`),
  });
  // Input Key → the successor Inputs that link to it (spec.md → 참조되는 Input 경고).
  const referencedBy: Record<string, string[]> = {};
  for (const r of dependents.data?.references ?? []) {
    const label = `${r.systemName}.${r.inputKey} (${r.mode})`;
    const list = (referencedBy[r.sourceInputKey] ??= []);
    if (!list.includes(label)) list.push(label);
  }
  const queries = useQuery({
    queryKey: ["admin", "queries"],
    queryFn: () => apiFetch<AdminQuery[]>("/admin/queries"),
  });
  const draft = useQuery({
    queryKey: draftKey(system.id),
    meta: { silent: true },
    queryFn: () =>
      apiFetch<VersionDefinition>(`/admin/systems/${system.id}/draft`).catch((e) => {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }),
  });
  const published = useQuery({
    queryKey: ["admin", "version", system.latestVersionId],
    queryFn: () => apiFetch<VersionDefinition>(`/admin/versions/${system.latestVersionId}`),
    enabled: system.latestVersionId != null,
  });
  const startEdit = useMutation({
    mutationFn: () => apiFetch(`/admin/systems/${system.id}/draft`, { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: draftKey(system.id) });
      onChanged();
    },
  });

  const waiting =
    lookups.isPending ||
    queries.isPending ||
    draft.isPending ||
    (system.latestVersionId != null && published.isPending);
  if (waiting) return <Spin />;
  if (!lookups.data || !queries.data) return null;

  const querySqlById = Object.fromEntries(queries.data.map((q) => [q.id, q.sqlText]));
  const both = draft.data && published.data;
  const shown = (view === "published" && published.data) || draft.data || published.data || null;
  if (!shown) {
    return (
      <DraftBar
        mode="readonly"
        versionNo={null}
        dirty={false}
        errors={[]}
        busy={startEdit.isPending}
        onStartEdit={() => startEdit.mutate()}
        onSaveDisplay={() => {}}
        onSave={() => {}}
        onDiscard={() => {}}
        onReview={() => {}}
      />
    );
  }
  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      {both && (
        // Labels of the latest published version can be fixed even while a Draft is open
        // (the server mirrors them into the Draft). Unsaved Draft edits must be saved first.
        <Segmented
          value={shown.state === "DRAFT" ? "draft" : "published"}
          onChange={(v) => setView(v as "draft" | "published")}
          options={[
            { value: "draft", label: "Draft", disabled: editorDirty && view !== "draft" },
            {
              value: "published",
              label: `발행 버전 v${published.data!.versionNo}`,
              disabled: editorDirty && view !== "published",
            },
          ]}
        />
      )}
      <Editor
        key={`${shown.state}-${shown.versionId}`}
        system={system}
        version={shown}
        published={published.data ?? null}
        lookups={lookups.data}
        querySqlById={querySqlById}
        linkSources={linkSources}
        referencedBy={referencedBy}
        onStartEdit={() => startEdit.mutate()}
        startingEdit={startEdit.isPending}
        onPublished={(versionNo) => {
          // The tab stays mounted (P9zv): the published Draft is gone.
          qc.invalidateQueries({ queryKey: draftKey(system.id) });
          onPublished(versionNo);
        }}
        onDirtyChange={setEditorDirty}
        onDisplaySaved={() => qc.invalidateQueries({ queryKey: draftKey(system.id) })}
        basicDirty={basicDirty}
        onGoBasic={onGoBasic}
        previewNow={!!previewPublished && shown.state !== "DRAFT"}
        onPreviewShown={onPreviewShown}
        onChanged={() => {
          qc.invalidateQueries({ queryKey: draftKey(system.id) });
          onChanged();
        }}
      />
    </Space>
  );
}

type EditorProps = {
  system: SystemInfo;
  version: VersionDefinition;
  published: VersionDefinition | null;
  lookups: Lookups;
  querySqlById: Record<number, string>;
  linkSources?: LinkSource[];
  referencedBy: Record<string, string[]>;
  onStartEdit: () => void;
  startingEdit: boolean;
  onPublished: (versionNo: number) => void;
  onChanged: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onDisplaySaved: () => void;
  basicDirty?: boolean;
  onGoBasic?: () => void;
  previewNow?: boolean;
  onPreviewShown?: () => void;
};

/** One reason a save or publish failed, with where it points: `attr` is the query attribute
 * when an ADMIN Query save failed. `text` is set for a failure without a reason; the others are
 * worded when shown, with the Input's current name (labels → violationLabel). */
type Issue = ErrorField & { sectionKey?: string | null; attr?: string; text?: string };
type Rejection = { errors: Issue[]; keys: Set<string>; publish?: boolean };

function toRejection(
  e: unknown,
  where?: { sectionKey: string; inputKey: string; attr?: string },
): Rejection {
  if (!(e instanceof ApiError))
    return { errors: [{ reason: "", text: String(e) }], keys: new Set() };
  if (e.fields.length === 0) return { errors: [{ reason: "", text: e.message }], keys: new Set() };
  const fields = e.fields.map((f) => ({ ...where, ...f }) as Issue);
  // Mark the most specific place: the Input if there is one, else the Section.
  const keys = new Set(
    fields.map((f) => f.inputKey ?? f.sectionKey).filter((k): k is string => !!k),
  );
  return { errors: fields, keys };
}

function Editor(p: EditorProps) {
  const compact = useCompactEditor();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    // An immediate Escape can unmount the Drawer before its motion callback runs.
    // Restore after the open state changes and the Drawer's focus trap is released.
    if (!drawerOpen && compact && opener.current?.isConnected)
      opener.current.focus({ preventScroll: true });
  }, [drawerOpen, compact]);
  // A just-added Input: once its settings are drawn, bring its option settings into view
  // (screens.md → S8 → 추가). Inputs without that area keep the settings at the top.
  const [revealAdded, setRevealAdded] = useState<string | null>(null);
  useEffect(() => {
    if (!revealAdded) return;
    const frame = requestAnimationFrame(() => {
      setRevealAdded(null);
      // Scroll the settings pane (or the Drawer body) only: scrollIntoView would also move the
      // page when the pane runs past the bottom of the iframe.
      const area = document.querySelector('section[aria-label="선택지 설정"]');
      const pane = area?.closest(".reg-def-settings, .ant-drawer-body");
      if (!area || !pane) return;
      const offset = area.getBoundingClientRect().top - pane.getBoundingClientRect().top;
      pane.scrollTo?.({ top: pane.scrollTop + offset - 12, behavior: "smooth" });
    });
    return () => cancelAnimationFrame(frame);
  }, [revealAdded, drawerOpen]);
  const [mode, setMode] = useState("edit");
  // 버전 탭 → [발행한 폼 확인]: the published version's preview (screens.md → 버전 · 일괄 적용).
  const { previewNow, onPreviewShown } = p;
  if (previewNow && mode !== "preview") setMode("preview");
  useEffect(() => {
    if (previewNow) onPreviewShown?.();
  }, [previewNow, onPreviewShown]);
  // Like the tabs before (P9zv), the preview mounts on its first visit and then stays.
  const [previewSeen, setPreviewSeen] = useState(false);
  if (mode === "preview" && !previewSeen) setPreviewSeen(true);
  const formCanvas = useRef<HTMLElement>(null);
  const formScroll = useRef<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    if (mode === "edit" && formScroll.current) {
      if (compact) window.scrollTo({ ...formScroll.current, behavior: "instant" });
      else if (formCanvas.current) {
        formCanvas.current.scrollTop = formScroll.current.top;
        formCanvas.current.scrollLeft = formScroll.current.left;
      }
      formScroll.current = null;
    }
  }, [mode, compact]);
  const qc = useQueryClient();
  const isDraft = p.version.state === "DRAFT";
  const defs = p.lookups.inputTypeAttrDefs;
  const fixed = isDraft ? fixedKeysOf(p.published) : undefined;
  const [state, setState] = useState<EditorState>(() => fromDefinition(p.version, fixed));
  const [baseline, setBaseline] = useState<Definition>(p.version);
  const [dirty, setDirty] = useState(false);
  const [selected, setSelected] = useState<string | null>(() => {
    const zones = zonesOf<EInput, ESection>(state, {
      keepEmpty: true,
      groupOrder: state.find((s) => !s.subcatType)?.groups,
    });
    return (zones?.flatMap((z) => z.inputs) ?? state.flatMap((s) => s.inputs))[0]?.uid ?? null;
  });
  const [changes, setChanges] = useState<Change[]>(p.version.changes);
  const [warnings, setWarnings] = useState<DraftWarning[]>(p.version.warnings);
  // The API keeps no Draft save time: the bar shows the time of a save made here.
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [rejection, setRejection] = useState<Rejection>({ errors: [], keys: new Set() });
  const [jump, setJump] = useState<{
    uid: string;
    area?: SettingArea;
    attr?: string;
    seq: number;
  } | null>(null);
  const [adding, setAdding] = useState<{
    kind: "input" | "group";
    initial?: InputTarget;
  } | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const addOpener = useRef<HTMLElement | null>(null);
  const startAdding = (kind: "input" | "group", initial?: InputTarget) => {
    addOpener.current = document.activeElement as HTMLElement;
    setAdding({ kind, initial });
  };
  const switchMode = (next: string) => {
    if (mode === "edit")
      formScroll.current = compact
        ? { top: window.scrollY, left: window.scrollX }
        : {
            top: formCanvas.current?.scrollTop ?? 0,
            left: formCanvas.current?.scrollLeft ?? 0,
          };
    setMode(next);
  };
  const inputCount = state.reduce((n, s) => n + s.inputs.length, 0);
  // Cards name a plugin Action by its label; the settings panel shares this query.
  const plugins = useQuery({
    queryKey: ["action-plugins"],
    queryFn: () => apiFetch<ActionPlugin[]>("/admin/action-plugins"),
    enabled: state.some((s) => s.inputs.some((i) => getAttr(i, "action_type")[0] === "PLUGIN")),
  });
  const pluginLabel = (key: string) => plugins.data?.find((x) => x.key === key)?.label;
  const optionApis = useQuery({
    queryKey: ["option-apis"],
    queryFn: () => apiFetch<OptionApis>("/admin/option-apis"),
    enabled: state.some((s) => s.inputs.some((i) => getAttr(i, "option_source")[0] === "API")),
  });
  const optionApiLabel = (key: string) => optionApis.data?.apis.find((x) => x.key === key)?.label;
  const optionApiRequired = (key: string) =>
    optionApis.data?.apis
      .find((x) => x.key === key)
      ?.params.filter((p) => p.required)
      .map((p) => p.name);
  // Inputs whose card asks for more settings (screens.md → S8 → 패널 아래 줄).
  const needing = state
    .flatMap((s) => s.inputs)
    .filter(
      (i) =>
        cardSummary(i, {
          attrDefs: defs,
          pluginLabel,
          optionApiLabel,
          optionApiRequired,
          rejected: rejection.keys.has(i.inputKey),
        }).needs,
    ).length;
  const cancelAdding = () => {
    setAdding(null);
    // The Modal unmounts on cancel, before its own after-close focus restoration.
    requestAnimationFrame(() => {
      const trigger = addOpener.current?.isConnected ? addOpener.current : addButton.current;
      trigger?.focus({ preventScroll: true });
    });
  };
  const { onDirtyChange } = p;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const edit = (next: EditorState) => {
    if (next === state) return;
    setState(next);
    setDirty(true);
  };

  // Save edited ADMIN Queries first (they are shared, not versioned), then the whole Draft.
  async function saveDraft(): Promise<void> {
    let s = state;
    for (const sec of s) {
      for (const inp of sec.inputs) {
        for (const [key, sql] of queriesToSave(inp, defs)) {
          const id = getAttr(inp, key)[0];
          try {
            if (id) {
              await apiFetch(`/admin/queries/${id}`, { method: "PATCH", body: { sqlText: sql } });
            } else {
              const q = await apiFetch<AdminQuery>("/admin/queries", {
                method: "POST",
                body: { purpose: QUERY_ATTR_PURPOSE[key], sqlText: sql },
              });
              s = updateInput(s, inp.uid, (i) => setAttr(i, key, [String(q.id)]));
            }
            s = updateInput(s, inp.uid, (i) => {
              const rest = { ...i.querySql };
              delete rest[key];
              return { ...i, querySql: rest };
            });
          } catch (e) {
            setState(s);
            throw {
              rejection: toRejection(e, {
                sectionKey: sec.sectionKey,
                inputKey: inp.inputKey,
                attr: key,
              }),
            };
          }
        }
      }
    }
    setState(s);
    qc.invalidateQueries({ queryKey: ["admin", "queries"] });
    try {
      const saved = await apiFetch<VersionDefinition>(`/admin/systems/${p.system.id}/draft`, {
        method: "PUT",
        body: toDefinition(s, defs),
      });
      setChanges(saved.changes);
      setWarnings(saved.warnings);
      setSavedAt(new Date().toTimeString().slice(0, 5));
      // An Input Group exists through its Inputs, so the saved Draft has no empty ones.
      setState(emptyGroups(s).reduce((x, g) => removeGroup(x, g), s));
      setDirty(false);
      setRejection({ errors: [], keys: new Set() });
    } catch (e) {
      throw { rejection: toRejection(e) };
    }
  }

  const onFail = (e: unknown) =>
    setRejection((e as { rejection?: Rejection }).rejection ?? toRejection(e));

  const save = useMutation({ mutationFn: saveDraft, meta: { silent: true }, onError: onFail });
  const publish = useMutation({
    meta: { silent: true },
    mutationFn: async () => {
      if (dirty) await saveDraft();
      try {
        return await apiFetch<PublishResult>(`/admin/systems/${p.system.id}/draft/publish`, {
          method: "POST",
          body: {},
        });
      } catch (e) {
        throw { rejection: { ...toRejection(e), publish: true } };
      }
    },
    onError: onFail,
    onSuccess: (r) => {
      setDirty(false);
      // No result dialog: the review already showed it, and v1 gets the Versions tab's box.
      message.success(`v${r.versionNo}를 발행했습니다`);
      p.onPublished(r.versionNo);
    },
  });
  const discard = useMutation({
    mutationFn: () => apiFetch(`/admin/systems/${p.system.id}/draft`, { method: "DELETE" }),
    onSuccess: () => {
      setDirty(false);
      p.onChanged();
    },
  });
  const saveDisplay = useMutation({
    mutationFn: () => {
      const current = toDefinition(state, defs);
      const before = new Map(baseline.sections.map((s) => [s.sectionKey, s]));
      const beforeInputs = new Map(
        baseline.sections.flatMap((s) => s.inputs.map((i) => [i.inputKey, i] as const)),
      );
      // Each Section sends what changed: its name, and the Item guidance (null when cleared).
      const sections = current.sections.flatMap((s) => {
        const b = before.get(s.sectionKey);
        const guide = ITEM_GUIDE_KEYS.filter((k) => (b?.[k] ?? null) !== (s[k] ?? null));
        const changed = {
          ...(b?.name !== s.name ? { name: s.name } : {}),
          ...Object.fromEntries(guide.map((k) => [k, s[k] ?? null])),
        };
        return Object.keys(changed).length ? [{ sectionKey: s.sectionKey, ...changed }] : [];
      });
      const inputs = current.sections
        .flatMap((s) => s.inputs)
        .filter((i) => {
          const b = beforeInputs.get(i.inputKey);
          return b?.label !== i.label || (b?.description ?? null) !== (i.description ?? null);
        })
        .map((i) => ({ inputKey: i.inputKey, label: i.label, description: i.description ?? null }));
      return apiFetch(`/admin/versions/${p.version.versionId}/display`, {
        method: "PATCH",
        body: { sections, inputs },
      });
    },
    onSuccess: () => {
      setBaseline(toDefinition(state, defs));
      setDirty(false);
      qc.invalidateQueries({ queryKey: ["admin", "version", p.version.versionId] });
      p.onDisplaySaved(); // the server mirrored the edits into the Draft
    },
  });

  const selectedSection = state.find((s) => s.uid === selected);
  const selectedInput = state.flatMap((s) => s.inputs).find((i) => i.uid === selected);
  const groups = state.find((s) => !s.subcatType)?.groups ?? [];
  const selectedGroup = groups.find((g) => groupNodeId(g) === selected);
  /** [저장]·[버전 발행]: saving drops empty Input Groups, so ask first (screens.md → S8). */
  const confirmEmptyGroups = (then: () => void) => {
    const empty = emptyGroups(state);
    if (empty.length === 0) return then();
    Modal.confirm({
      title: `Input이 없는 Input Group은 저장되지 않습니다: ${empty.join(", ")}`,
      okText: "저장",
      cancelText: "취소",
      onOk: then,
    });
  };
  const busy = save.isPending || publish.isPending || discard.isPending || saveDisplay.isPending;
  const selectedName =
    selectedInput?.label ??
    selectedGroup ??
    (selectedSection ? (selectedSection.subcatType ? selectedSection.name : "Common") : "");
  const select = (uid: string) => {
    opener.current = document.activeElement as HTMLElement;
    setSelected(uid);
    setJump(null);
    if (compact) setDrawerOpen(true);
  };
  // An error link: select its Input (or Section) and open the area and SQL dialog it points at
  // (ui/screens.md → S8 입력 정의 편집기 → 오류 목록).
  const goTo = (issue: Issue) => {
    const inp = state.flatMap((s) => s.inputs).find((i) => i.inputKey === issue.inputKey);
    const uid = inp?.uid ?? state.find((s) => s.sectionKey === issue.sectionKey)?.uid;
    if (!uid) return;
    focusSelection(uid);
    if (inp) {
      const where = violationArea(
        issue.attr ? { reason: "", detail: issue.attr } : issue,
        inp,
        defs,
        p.querySqlById,
      );
      setJump((j) => ({ uid, ...where, seq: (j?.seq ?? 0) + 1 }));
    }
    if (compact) setDrawerOpen(true);
  };
  const [reviewing, setReviewing] = useState(false);
  const problems = isDraft ? draftProblems(state, defs) : [];
  const inputName = (key?: string | null) =>
    state.flatMap((s) => s.inputs).find((i) => i.inputKey === key)?.label || undefined;
  /** Back in the form: select the Input and open the settings area its problem points at. */
  const reveal = (uid: string) => {
    if (mode !== "edit") switchMode("edit");
    focusSelection(uid);
    const area = problems.find((x) => x.uid === uid)?.area;
    setJump((j) => ({ uid, area, seq: (j?.seq ?? 0) + 1 }));
    if (compact) setDrawerOpen(true);
  };
  // A refusal in words, naming the Input (or Item별 Input Group) as it is now called.
  const issueText = (issue: Issue) => {
    if (!issue.reason) return issue.text ?? "";
    const inp = state.flatMap((s) => s.inputs).find((i) => i.inputKey === issue.inputKey);
    const sec = state.find((s) => s.sectionKey === issue.sectionKey);
    return violationLabel(issue, {
      where: inp ? inp.label || undefined : sec?.subcatType ? sec.name : undefined,
      attrLabel: (key) => defs.find((d) => d.inputType === inp?.type && d.attrKey === key)?.label,
    });
  };
  // Errors of the selected Input from the last save, counted by detail area.
  const selectedIssues: Partial<Record<SettingArea, { errors: number }>> = {};
  for (const issue of rejection.errors) {
    if (!selectedInput || issue.inputKey !== selectedInput.inputKey) continue;
    const { area } = violationArea(
      issue.attr ? { reason: "", detail: issue.attr } : issue,
      selectedInput,
      defs,
      p.querySqlById,
    );
    if (area) selectedIssues[area] = { errors: (selectedIssues[area]?.errors ?? 0) + 1 };
  }
  const focusSelection = (uid: string) => {
    setSelected(uid);
    requestAnimationFrame(() => {
      const nodes = [
        ...document.querySelectorAll<HTMLElement>("[data-select-uid], [data-zone-uid]"),
      ];
      const node =
        nodes.find((node) => node.dataset.selectUid === uid) ??
        nodes
          .find((node) => node.dataset.zoneUid === uid)
          ?.querySelector<HTMLElement>("[data-zone-head] > button[aria-pressed]");
      node?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
      node?.focus({ preventScroll: true });
      opener.current = node ?? null;
    });
  };
  const remove = (uid: string, groupName?: string) => {
    const section = state.find((s) => s.uid === uid);
    const owner = state.find((s) => s.inputs.some((i) => i.uid === uid));
    const input = owner?.inputs.find((i) => i.uid === uid);
    const common = state.find((s) => !s.subcatType);
    const inputs = groupName
      ? (common?.inputs.filter((i) => i.inputGroup === groupName) ?? [])
      : (section?.inputs ?? (input ? [input] : []));
    const refs = groupName
      ? []
      : [
          ...new Set(
            inputs
              .flatMap((i) => p.referencedBy[i.inputKey] ?? [])
              .map((label) => label.replace(/ \(\w+\)$/, "")),
          ),
        ];
    const title = groupName
      ? `${groupName} 삭제`
      : section
        ? `${section.name} 삭제`
        : refs.length
          ? "후행이 연결한 Input입니다"
          : `${input?.label} 삭제`;
    Modal.confirm({
      title,
      content: (
        <Space orientation="vertical">
          <div>
            {groupName ?? section?.name ?? `${input?.label} (${input?.inputKey})`}
            {(groupName || section) && ` · Input ${inputs.length}개`}
          </div>
          {groupName && <div>Input은 Common으로 이동합니다</div>}
          {section && <div>안의 Input도 함께 삭제합니다</div>}
          {refs.length > 0 && (
            <div>
              {refs.join(", ")}이(가) 이 Input을 연결 원본으로 씁니다. 지우면 그 연결이 끊깁니다.
            </div>
          )}
        </Space>
      ),
      okText: refs.length ? "지우기" : "삭제",
      okButtonProps: { danger: true },
      cancelText: "취소",
      onOk: () => {
        const next = groupName
          ? removeGroup(state, groupName)
          : removeInput(removeSection(state, uid), uid);
        edit(next);
        const neighbors =
          owner?.inputs.filter((i) => (i.inputGroup ?? null) === (input?.inputGroup ?? null)) ?? [];
        const at = neighbors.findIndex((i) => i.uid === uid);
        const sectionAt = state.findIndex((s) => s.uid === uid);
        const sectionNeighbor =
          state.slice(sectionAt + 1).flatMap((s) => s.inputs)[0]?.uid ??
          state
            .slice(0, sectionAt)
            .flatMap((s) => s.inputs)
            .at(-1)?.uid;
        const nextSelected = groupName
          ? (inputs[0]?.uid ?? common?.uid)
          : input
            ? (neighbors[at + 1]?.uid ??
              neighbors[at - 1]?.uid ??
              (input.inputGroup ? groupNodeId(input.inputGroup) : owner?.uid))
            : (sectionNeighbor ?? common?.uid);
        if (nextSelected) focusSelection(nextSelected);
        else setSelected(null);
      },
    });
  };
  const typeNames = Object.fromEntries(
    (p.lookups.codes.INPUT_TYPE ?? []).map((c) => [c.code, c.name]),
  );
  // The selected Input's zone peers: the bottom row's [↑] [↓] stop at its ends.
  const peers = selectedInput
    ? (state
        .find((s) => s.inputs.includes(selectedInput))
        ?.inputs.filter((i) => (i.inputGroup ?? null) === (selectedInput.inputGroup ?? null)) ?? [])
    : [];
  const removeSelected = !isDraft
    ? undefined
    : selectedInput
      ? () => remove(selectedInput.uid)
      : selectedGroup
        ? () => remove(groupNodeId(selectedGroup), selectedGroup)
        : selectedSection?.subcatType
          ? () => remove(selectedSection.uid)
          : undefined;
  const settings = (
    <>
      <div className="reg-def-settings-title">
        <div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>
            {selectedInput
              ? "Input 설정"
              : selectedSection?.subcatType
                ? "Item별 Input Group 설정"
                : "Input Group 설정"}
          </div>
          {(selectedInput || selectedGroup || selectedSection) && (
            <div style={{ fontSize: 12, color: C.muted }}>
              {selectedInput?.required ? `${selectedName} · 필수 입력` : selectedName}
            </div>
          )}
        </div>
        {selectedInput && (
          <Tag className="reg-canvas-tag">
            {typeNames[selectedInput.type] ?? selectedInput.type}
          </Tag>
        )}
      </div>
      {selectedSection && !selectedSection.subcatType ? (
        <Space orientation="vertical">
          <div>Input Group이 없는 공통 Input입니다</div>
          {isDraft && (
            <Button
              onClick={() => {
                setDrawerOpen(false);
                startAdding("input", { zone: selectedSection.uid });
              }}
            >
              Input 추가
            </Button>
          )}
        </Space>
      ) : (
        <PropertyPanel
          scope={p.system.scope}
          section={selectedSection}
          input={selectedInput}
          group={selectedGroup}
          groups={groups}
          checkZoneName={(name, kind, own) => zoneNameError(state, name, { kind, own })}
          onInputGroupChange={(uid, group) => edit(setInputGroup(state, uid, group))}
          onGroupRename={(from, to) => {
            edit(renameGroup(state, from, to));
            setSelected(groupNodeId(to));
          }}
          inputSubcat={
            state.find((s) => s.inputs.some((i) => i.uid === selected))?.subcatType ?? null
          }
          ownerName={state.find((s) => s.inputs.some((i) => i.uid === selected))?.name}
          issues={selectedIssues}
          jump={jump && jump.uid === selected ? jump : undefined}
          linkSources={p.linkSources}
          referencedBy={selectedInput ? p.referencedBy[selectedInput.inputKey] : undefined}
          templateInputs={selectedInput ? templateCandidates(state, selectedInput.uid) : undefined}
          attrDefs={defs}
          codes={p.lookups.codes}
          subcatTypes={p.lookups.subcatTypes}
          querySqlById={p.querySqlById}
          mode={isDraft ? "edit" : "display"}
          onMove={
            selectedInput && isDraft
              ? (dir) => edit(moveInput(state, selectedInput.uid, dir))
              : undefined
          }
          first={peers[0] === selectedInput}
          last={peers.at(-1) === selectedInput}
          onRemove={removeSelected}
          onSectionChange={(patch) => {
            if (!selectedSection) return;
            const uid = selectedSection.uid;
            if (patch.name !== undefined) edit(renameSection(state, uid, patch.name));
            else if (patch.sectionKey !== undefined)
              edit(rekeySection(state, uid, patch.sectionKey));
            else edit(updateSection(state, uid, patch));
          }}
          onInputChange={(next) => {
            // A new label may suggest a new key; an edited key stops following it.
            let s = updateInput(state, next.uid, () => next);
            if (next.label !== selectedInput?.label) s = relabelInput(s, next.uid, next.label);
            if (next.inputKey !== selectedInput?.inputKey)
              s = rekeyInput(s, next.uid, next.inputKey);
            edit(s);
          }}
        />
      )}
    </>
  );
  return (
    <Space orientation="vertical" style={{ width: "100%" }} size="middle">
      <DraftBar
        mode={isDraft ? "draft" : "readonly"}
        versionNo={isDraft ? (p.published?.versionNo ?? null) : (p.version.versionNo ?? null)}
        dirty={dirty}
        savedAt={savedAt}
        warnings={warnings}
        errors={rejection.errors.map((issue) => ({
          text: issueText(issue),
          title: issue.reason ? violationTitle(issue) : undefined,
          go: issue.inputKey || issue.sectionKey ? () => goTo(issue) : undefined,
        }))}
        errorTitle={rejection.publish ? "발행하지 못했습니다" : undefined}
        busy={busy || p.startingEdit}
        onStartEdit={p.onStartEdit}
        onSaveDisplay={() => saveDisplay.mutate()}
        onSave={() => confirmEmptyGroups(() => save.mutate())}
        onDiscard={() => discard.mutate()}
        onReview={() => setReviewing(true)}
      />
      {isDraft && !p.published && (
        <NextStep
          problem={problems[0]}
          inputCount={inputCount}
          mode={mode === "preview" ? "preview" : "edit"}
          onResume={() => reveal(problems[0].uid)}
          onAdd={() => {
            if (mode !== "edit") switchMode("edit");
            startAdding("input");
          }}
          onPreview={() => switchMode("preview")}
          onReview={() => setReviewing(true)}
        />
      )}
      {isDraft && (
        <PublishReview
          open={reviewing}
          versionNo={(p.published?.versionNo ?? 0) + 1}
          first={!p.published}
          system={p.system}
          inputs={state.flatMap((s) =>
            s.inputs.map((i) => ({
              uid: i.uid,
              name: i.label || "이름 없는 Input",
              required: i.required ?? false,
              kind: `${typeNames[i.type] ?? i.type} · ${
                s.subcatType ? s.name : (i.inputGroup ?? "별도 Group 없음")
              }`,
              summary: cardSummary(i, { attrDefs: defs, pluginLabel, optionApiLabel }).text,
            })),
          )}
          problems={problems}
          emptyGroups={emptyGroups(state)}
          basicDirty={p.basicDirty ?? false}
          draftDirty={dirty}
          changes={changes.map(changeLabel)}
          warnings={warnings.map((w) => warningLabel(w, inputName(w.inputKey)))}
          queries={publishCounts(state).queries}
          actions={publishCounts(state).actions}
          publishing={publish.isPending}
          onClose={() => setReviewing(false)}
          // Empty Input Groups were told in the dialog: no second question (P9zx 결정 2).
          onPublish={() => {
            setReviewing(false);
            publish.mutate();
          }}
          onEditBasic={() => {
            setReviewing(false);
            p.onGoBasic?.();
          }}
          onEditInput={(uid) => {
            setReviewing(false);
            reveal(uid);
          }}
          onEditForm={() => {
            setReviewing(false);
            switchMode("edit");
          }}
        />
      )}
      <div className="reg-panel reg-definition-panel">
        <div className="reg-def-head">
          <Segmented
            value={mode}
            onChange={(next) => switchMode(next as string)}
            options={[
              {
                value: "edit",
                label: (
                  <span>
                    <AppstoreOutlined /> 폼 구성
                  </span>
                ),
              },
              {
                value: "preview",
                label: (
                  <span>
                    <EyeOutlined /> 미리보기
                  </span>
                ),
              },
            ]}
          />
          <Space className="reg-def-head-actions">
            <span style={{ fontSize: 11, color: C.muted }}>Input {inputCount}개</span>
            {isDraft && mode === "edit" && (
              <>
                <Button onClick={() => startAdding("group")}>Group 추가</Button>
                <Button
                  type="primary"
                  ref={addButton}
                  icon={<PlusOutlined />}
                  aria-label="Input 추가"
                  onClick={() => startAdding("input")}
                >
                  Input 추가
                </Button>
              </>
            )}
          </Space>
        </div>
        <div hidden={mode !== "edit"}>
          <div className="reg-def-editor">
            <section ref={formCanvas} aria-label="폼 구성 영역" className="reg-def-canvas">
              <div className="reg-def-canvas-head">
                <strong>폼 구성</strong> <Tag className="reg-canvas-tag">{`${inputCount}개`}</Tag>
                <div className="reg-canvas-card-type">
                  Input을 선택하면 설정 패널이 열립니다. 실제 값은 &apos;미리보기&apos;에서
                  입력하세요.
                </div>
              </div>
              {isDraft && inputCount > 0 && (
                <div className="reg-canvas-hint">
                  <HolderOutlined aria-hidden="true" /> 왼쪽 핸들을 끌어 순서를 바꾸거나 Group으로
                  옮기세요.
                </div>
              )}
              <FormCanvas
                state={state}
                selected={selected}
                onSelect={select}
                readOnly={!isDraft}
                errorKeys={rejection.keys}
                onAddInput={(uid, group) =>
                  startAdding("input", { zone: group ? groupNodeId(group) : uid })
                }
                onAddGroup={() => startAdding("group")}
                onReorder={edit}
                onMove={(uid, dir) => edit(moveInput(moveSection(state, uid, dir), uid, dir))}
                onMoveGroup={(name, dir) => edit(moveGroup(state, name, dir))}
                onRemoveGroup={(name) => remove(groupNodeId(name), name)}
                onRemove={(uid) => remove(uid)}
                userDefinedTypes={p.lookups.subcatTypes
                  .filter((t) => t.userDefined)
                  .map((t) => t.typeCode)}
                typeNames={typeNames}
                attrDefs={defs}
                pluginLabel={pluginLabel}
                optionApiLabel={optionApiLabel}
                optionApiRequired={optionApiRequired}
              />
              {inputCount > 0 && (
                <div className="reg-canvas-end">
                  실제 값은 &apos;미리보기&apos;에서 시험하세요.
                  {isDraft && (
                    <Button
                      type="link"
                      size="small"
                      aria-label="폼 끝에 Input 추가"
                      onClick={() => startAdding("input")}
                    >
                      + Input 추가
                    </Button>
                  )}
                </div>
              )}
            </section>
            {!compact && (
              <section aria-label="설정 영역" className="reg-def-settings">
                {settings}
              </section>
            )}
          </div>
          <div className="reg-def-foot">
            <div role="status" aria-label="폼 구성 상태">
              {inputCount === 0 ? (
                "사용자에게 받을 정보를 하나씩 추가하세요."
              ) : needing > 0 ? (
                <>
                  <strong>{`${needing}개 Input`}</strong>에 설정이 더 필요해요. 미리보기에서도
                  확인할 수 있습니다.
                </>
              ) : (
                <>
                  Input <strong>{`${inputCount}개`}</strong>를 구성했어요. 다음은 입력 화면에서 직접
                  입력해 보세요.
                </>
              )}
            </div>
            <Button
              aria-label="미리보기로 이동"
              icon={<ArrowRightOutlined />}
              iconPlacement="end"
              onClick={() => switchMode("preview")}
            >
              미리보기
            </Button>
          </div>
        </div>
        {previewSeen && (
          <section aria-label="미리보기" hidden={mode !== "preview"} className="reg-def-preview">
            <PreviewPane
              state={state}
              querySqlById={p.querySqlById}
              subcatTypes={p.lookups.subcatTypes}
              scope={p.system.scope}
              name={p.system.systemName}
              description={p.system.description}
            />
          </section>
        )}
      </div>
      <Drawer
        title={`${selectedName} 설정`}
        open={compact && drawerOpen}
        onClose={() => setDrawerOpen(false)}
        // The open-state effect restores the actual canvas trigger captured on selection.
        focusable={{ focusTriggerAfterClose: false }}
        size={410}
        styles={{ wrapper: { maxWidth: "100vw" }, body: { padding: 30 } }}
        destroyOnHidden
      >
        {settings}
      </Drawer>
      {adding && (
        <AddDialog
          lookups={p.lookups}
          scope={p.system.scope}
          state={state}
          selected={selected}
          kind={adding.kind}
          initial={adding.initial}
          onCancel={cancelAdding}
          onAddSection={(s) => {
            const next = addSection(state, s);
            edit(next);
            focusSelection(next[next.length - 1].uid);
            setAdding(null);
          }}
          onAddGroup={(name) => {
            edit(addGroup(state, name));
            focusSelection(groupNodeId(name));
            setAdding(null);
          }}
          onAddInput={(target, i) => {
            const common = state.find((s) => !s.subcatType)!;
            const group = common.groups?.find((g) => groupNodeId(g) === target.zone);
            const next = addInput(state, group ? common.uid : target.zone, i, group);
            const added = next.flatMap((s) => s.inputs).find((x) => x.inputKey === i.inputKey)!;
            edit(next);
            focusSelection(added.uid);
            setAdding(null);
            setRevealAdded(added.uid);
            if (compact) setDrawerOpen(true);
          }}
        />
      )}
    </Space>
  );
}
