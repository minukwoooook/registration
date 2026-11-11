import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Drawer, Modal, Segmented, Space, Spin, Tabs } from "antd";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ApiError, apiFetch, type ErrorField } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type {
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
import { DraftBar, WarningList } from "./DraftBar";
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
import { changeLabel, violationLabel } from "./labels";
import { violationArea, type SettingArea } from "./settingSummary";
import { useCompactEditor } from "./useCompactEditor";

type Props = {
  system: SystemInfo;
  /** After a version is published (the page moves to the versions tab). */
  onPublished: () => void;
  /** After a Draft is created or discarded (the page reloads the System). */
  onChanged: () => void;
  /** Whether the editor has unsaved changes (the page marks the tab and guards leaving). */
  onDirtyChange?: (dirty: boolean) => void;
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
export function InputsTab({ system, onPublished, onChanged, onDirtyChange }: Props) {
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
        changes={[]}
        errors={[]}
        busy={startEdit.isPending}
        onStartEdit={() => startEdit.mutate()}
        onSaveDisplay={() => {}}
        onSave={() => {}}
        onDiscard={() => {}}
        onPublish={() => {}}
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
        onPublished={() => {
          // The tab stays mounted (P9zv): the published Draft is gone.
          qc.invalidateQueries({ queryKey: draftKey(system.id) });
          onPublished();
        }}
        onDirtyChange={setEditorDirty}
        onDisplaySaved={() => qc.invalidateQueries({ queryKey: draftKey(system.id) })}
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
  onPublished: () => void;
  onChanged: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onDisplaySaved: () => void;
};

/** One reason a save or publish failed, with where it points: `attr` is the query attribute
 * when an ADMIN Query save failed. */
type Issue = ErrorField & { sectionKey?: string | null; attr?: string; text: string };
type Rejection = { errors: Issue[]; keys: Set<string> };

function toRejection(
  e: unknown,
  where?: { sectionKey: string; inputKey: string; attr?: string },
): Rejection {
  if (!(e instanceof ApiError))
    return { errors: [{ reason: "", text: String(e) }], keys: new Set() };
  if (e.fields.length === 0) return { errors: [{ reason: "", text: e.message }], keys: new Set() };
  const fields = e.fields.map((f) => ({ ...where, ...f }) as Omit<Issue, "text">);
  // Mark the most specific place: the Input if there is one, else the Section.
  const keys = new Set(
    fields.map((f) => f.inputKey ?? f.sectionKey).filter((k): k is string => !!k),
  );
  return { errors: fields.map((f) => ({ ...f, text: violationLabel(f) })), keys };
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
  const [mode, setMode] = useState("edit");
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
  const [rejection, setRejection] = useState<Rejection>({ errors: [], keys: new Set() });
  const [jump, setJump] = useState<{
    uid: string;
    area?: SettingArea;
    attr?: string;
    seq: number;
  } | null>(null);
  const [adding, setAdding] = useState<{ initial?: InputTarget } | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const addOpener = useRef<HTMLElement | null>(null);
  const startAdding = (initial?: InputTarget) => {
    addOpener.current = document.activeElement as HTMLElement;
    setAdding({ initial });
  };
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
        throw { rejection: toRejection(e) };
      }
    },
    onError: onFail,
    onSuccess: (r) => {
      setDirty(false);
      Modal.success({
        title: `v${r.versionNo}를 발행했습니다`,
        okText: "확인",
        content: (
          <>
            <ul>
              {r.changes.map((c) => (
                <li key={changeLabel(c)}>{changeLabel(c)}</li>
              ))}
            </ul>
            <WarningList warnings={r.warnings} />
          </>
        ),
        onOk: p.onPublished,
      });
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
  const settings = (
    <>
      <div className="reg-def-settings-title">
        <div style={{ fontSize: 11, color: C.muted }}>
          {selectedInput
            ? "Input 설정"
            : selectedSection?.subcatType
              ? "Item별 Input Group 설정"
              : "Input Group 설정"}
        </div>
        <div style={{ fontSize: 16, fontWeight: 600 }}>{selectedName}</div>
      </div>
      {selectedSection && !selectedSection.subcatType ? (
        <Space orientation="vertical">
          <div>Input Group이 없는 공통 Input입니다</div>
          {isDraft && (
            <Button
              onClick={() => {
                setDrawerOpen(false);
                startAdding({ zone: selectedSection.uid });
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
        versionNo={p.version.versionNo ?? null}
        dirty={dirty}
        changes={changes}
        warnings={warnings}
        errors={rejection.errors.map((issue) => ({
          text: issue.text,
          go: issue.inputKey || issue.sectionKey ? () => goTo(issue) : undefined,
        }))}
        busy={busy || p.startingEdit}
        onStartEdit={p.onStartEdit}
        onSaveDisplay={() => saveDisplay.mutate()}
        onSave={() => confirmEmptyGroups(() => save.mutate())}
        onDiscard={() => discard.mutate()}
        onPublish={() => confirmEmptyGroups(() => publish.mutate())}
      />
      <div className="reg-panel reg-definition-panel">
        <Tabs
          activeKey={mode}
          onChange={(next) => {
            if (mode === "edit")
              formScroll.current = compact
                ? { top: window.scrollY, left: window.scrollX }
                : {
                    top: formCanvas.current?.scrollTop ?? 0,
                    left: formCanvas.current?.scrollLeft ?? 0,
                  };
            setMode(next);
          }}
          destroyOnHidden={false}
          tabBarExtraContent={
            <Space>
              <span style={{ fontSize: 11, color: C.muted }}>
                Input {state.reduce((n, s) => n + s.inputs.length, 0)}개
              </span>
              {isDraft && mode === "edit" && (
                <Button ref={addButton} aria-label="+ 추가" onClick={() => startAdding()}>
                  + 추가
                </Button>
              )}
            </Space>
          }
          items={[
            {
              key: "edit",
              label: "편집",
              children: (
                <div className="reg-def-editor">
                  <section ref={formCanvas} aria-label="폼 편집 영역" className="reg-def-canvas">
                    <FormCanvas
                      state={state}
                      selected={selected}
                      onSelect={select}
                      readOnly={!isDraft}
                      errorKeys={rejection.keys}
                      onAddInput={(uid, group) =>
                        startAdding({ zone: group ? groupNodeId(group) : uid })
                      }
                      onReorder={edit}
                      onMove={(uid, dir) => edit(moveInput(moveSection(state, uid, dir), uid, dir))}
                      onMoveGroup={(name, dir) => edit(moveGroup(state, name, dir))}
                      onRemoveGroup={(name) => remove(groupNodeId(name), name)}
                      onRemove={(uid) => remove(uid)}
                      userDefinedTypes={p.lookups.subcatTypes
                        .filter((t) => t.userDefined)
                        .map((t) => t.typeCode)}
                    />
                  </section>
                  {!compact && (
                    <section aria-label="설정 영역" className="reg-def-settings">
                      {settings}
                    </section>
                  )}
                </div>
              ),
            },
            {
              key: "preview",
              label: "미리보기",
              children: (
                <div className="reg-def-preview">
                  <PreviewPane
                    state={state}
                    querySqlById={p.querySqlById}
                    subcatTypes={p.lookups.subcatTypes}
                    scope={p.system.scope}
                  />
                </div>
              ),
            },
          ]}
        />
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
          }}
        />
      )}
    </Space>
  );
}
