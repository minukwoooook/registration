import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Drawer,
  Form,
  Input,
  Modal,
  Segmented,
  Select,
  Space,
  Spin,
  Tabs,
  Tag,
} from "antd";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { ApiError, apiFetch, type ErrorField } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type {
  AdminQuery,
  Change,
  Definition,
  Dependents,
  DraftWarning,
  InputType,
  Lookups,
  PredecessorList,
  PublishResult,
  Scope,
  SubcatType,
  SystemInfo,
  VersionDefinition,
} from "../../api/types";
import { useLeaveGuard } from "../../app/useLeaveGuard";
import { C } from "../../app/theme";
import { zonesOf } from "../registrations/zones";
import { FormCanvas } from "./FormCanvas";
import { DraftBar, WarningList } from "./DraftBar";
import { KeyHelp } from "./KeyHelp";
import { keyFromName } from "./keyGen";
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
  renameSection,
  setAttr,
  takenKeys,
  templateCandidates,
  toDefinition,
  updateInput,
  updateSection,
  type EditorState,
  type EInput,
  type ESection,
} from "./definitionModel";
import { changeLabel, violationLabel } from "./labels";
import { useCompactEditor } from "./useCompactEditor";

type Props = {
  system: SystemInfo;
  /** After a version is published (the page moves to the versions tab). */
  onPublished: () => void;
  /** After a Draft is created or discarded (the page reloads the System). */
  onChanged: () => void;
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
export function InputsTab({ system, onPublished, onChanged }: Props) {
  const qc = useQueryClient();
  const [view, setView] = useState<"draft" | "published">("draft");
  const [editorDirty, setEditorDirty] = useState(false);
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
        onPublished={onPublished}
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

type Rejection = { errors: string[]; keys: Set<string> };

function toRejection(e: unknown, where?: { sectionKey: string; inputKey: string }): Rejection {
  if (!(e instanceof ApiError)) return { errors: [String(e)], keys: new Set() };
  if (e.fields.length === 0) return { errors: [e.message], keys: new Set() };
  const fields = e.fields.map((f) => ({ ...where, ...f }) as ErrorField & { sectionKey?: string });
  // Mark the most specific place: the Input if there is one, else the Section.
  const keys = new Set(
    fields.map((f) => f.inputKey ?? f.sectionKey).filter((k): k is string => !!k),
  );
  return { errors: fields.map(violationLabel), keys };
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
  const formScroll = useRef<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    if (mode === "edit" && formScroll.current) {
      window.scrollTo({ ...formScroll.current, behavior: "instant" });
      formScroll.current = null;
    }
  }, [mode]);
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
  const [addingSection, setAddingSection] = useState(false);
  const [addingGroup, setAddingGroup] = useState(false);
  const [addingInputTo, setAddingInputTo] = useState<{ uid: string; group?: string } | null>(null);
  useLeaveGuard(dirty);
  const { onDirtyChange } = p;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const edit = (next: EditorState) => {
    setState(next);
    setDirty(true);
  };

  // Save edited ADMIN Queries first (they are shared, not versioned), then the whole Draft.
  async function saveDraft(): Promise<void> {
    let s = state;
    for (const sec of s) {
      for (const inp of sec.inputs) {
        for (const [key, sql] of Object.entries(inp.querySql)) {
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
              rejection: toRejection(e, { sectionKey: sec.sectionKey, inputKey: inp.inputKey }),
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
      const sections = current.sections
        .filter((s) => before.get(s.sectionKey)?.name !== s.name)
        .map((s) => ({ sectionKey: s.sectionKey, name: s.name }));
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
    if (compact) setDrawerOpen(true);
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
            <Button onClick={() => setAddingInputTo({ uid: selectedSection.uid })}>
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
        errors={rejection.errors}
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
            if (mode === "edit") formScroll.current = { top: window.scrollY, left: window.scrollX };
            setMode(next);
          }}
          destroyOnHidden={false}
          tabBarExtraContent={
            <span style={{ fontSize: 11, color: C.muted }}>
              Input {state.reduce((n, s) => n + s.inputs.length, 0)}개
            </span>
          }
          items={[
            {
              key: "edit",
              label: "편집",
              children: (
                <div className="reg-def-editor">
                  <section aria-label="폼 편집 영역" className="reg-def-canvas">
                    <FormCanvas
                      state={state}
                      selected={selected}
                      onSelect={select}
                      readOnly={!isDraft}
                      errorKeys={rejection.keys}
                      subcatTypes={p.lookups.subcatTypes}
                      onAddSection={() => setAddingSection(true)}
                      onAddGroup={() => setAddingGroup(true)}
                      onAddInput={(uid, group) => setAddingInputTo({ uid, group })}
                      onMove={(uid, dir) => edit(moveInput(moveSection(state, uid, dir), uid, dir))}
                      onMoveGroup={(name, dir) => edit(moveGroup(state, name, dir))}
                      onRemoveGroup={(name) => {
                        edit(removeGroup(state, name));
                        if (selected === groupNodeId(name)) setSelected(null);
                      }}
                      onRemove={(uid) => {
                        const remove = () => {
                          edit(removeInput(removeSection(state, uid), uid));
                          if (selected === uid) setSelected(null);
                        };
                        const gone = state
                          .flatMap((s) =>
                            s.uid === uid ? s.inputs : s.inputs.filter((i) => i.uid === uid),
                          )
                          .flatMap((i) => p.referencedBy[i.inputKey] ?? [])
                          .map((label) => label.replace(/ \(\w+\)$/, ""));
                        if (gone.length === 0) return remove();
                        Modal.confirm({
                          title: "후행이 연결한 Input입니다",
                          content: `${gone.join(", ")}이(가) 이 Input을 연결 원본으로 씁니다. 지우면 그 연결이 끊깁니다.`,
                          okText: "지우기",
                          okButtonProps: { danger: true },
                          cancelText: "취소",
                          onOk: remove,
                        });
                      }}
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
              label: "PM 미리보기",
              children: (
                <div className="reg-def-preview">
                  <PreviewPane
                    state={state}
                    querySqlById={p.querySqlById}
                    subcatTypes={p.lookups.subcatTypes}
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
      {addingSection && (
        <AddGroupDialog
          lookups={p.lookups}
          scope={p.system.scope}
          state={state}
          onCancel={() => setAddingSection(false)}
          onAdd={(s) => {
            const next = addSection(state, s);
            edit(next);
            setSelected(next[next.length - 1].uid);
            setAddingSection(false);
          }}
        />
      )}
      {addingGroup && (
        <AddInputGroupDialog
          error={(name) => zoneNameError(state, name, { kind: "group" })}
          onCancel={() => setAddingGroup(false)}
          onAdd={(name) => {
            edit(addGroup(state, name));
            setSelected(groupNodeId(name));
            setAddingGroup(false);
          }}
        />
      )}
      {addingInputTo && (
        <AddInputDialog
          lookups={p.lookups}
          taken={takenKeys(state).inputs}
          onCancel={() => setAddingInputTo(null)}
          onAdd={(i) => {
            const next = addInput(state, addingInputTo.uid, i, addingInputTo.group);
            const added = next.flatMap((s) => s.inputs).find((x) => x.inputKey === i.inputKey)!;
            edit(next);
            setSelected(added.uid);
            setAddingInputTo(null);
          }}
        />
      )}
    </Space>
  );
}

/** A key field that follows its name until the user edits it (spec.md → Key 자동 생성). */
function useSuggestedKey(suggest: (name: string) => string) {
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [edited, setEdited] = useState(false);
  return {
    name,
    key,
    edited,
    setName: (v: string) => {
      setName(v);
      if (!edited) setKey(suggest(v));
    },
    setKey: (v: string) => {
      setKey(v);
      setEdited(true);
    },
  };
}

// [+ Input Group 추가]: a name only, checked while typing (screens.md → 입력 정의 트리).
function AddInputGroupDialog({
  error,
  onAdd,
  onCancel,
}: {
  error: (name: string) => string | null;
  onAdd: (name: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const problem = name === "" ? null : error(name);
  return (
    <Modal
      open
      title="Input Group 추가"
      okText="추가"
      cancelText="취소"
      okButtonProps={{ disabled: name === "" || problem != null }}
      onOk={() => onAdd(name)}
      onCancel={onCancel}
    >
      <Form layout="vertical">
        <Form.Item
          label="이름"
          htmlFor="new-ig-name"
          validateStatus={problem ? "error" : undefined}
          help={problem}
        >
          <Input id="new-ig-name" value={name} onChange={(e) => setName(e.target.value)} />
        </Form.Item>
      </Form>
    </Modal>
  );
}

// [+ Item별 Input Group 추가]: the Sub Category first; only User Defined takes a name
// (screens.md → 입력 정의 트리, ADR-0020).
function AddGroupDialog({
  lookups,
  scope,
  state,
  onAdd,
  onCancel,
}: {
  lookups: Lookups;
  scope: SystemInfo["scope"];
  state: EditorState;
  onAdd: (s: {
    sectionKey: string;
    name: string;
    subcatType: string;
    keyFollowsName: boolean;
  }) => void;
  onCancel: () => void;
}) {
  const taken = takenKeys(state).sections;
  const named = useSuggestedKey((n) => keyFromName(n, "sec_", taken));
  const [typeCode, setTypeCode] = useState<string>();
  const type = lookups.subcatTypes.find((t) => t.typeCode === typeCode);
  const used = new Set(state.map((s) => s.subcatType));
  const whyNot = (t: SubcatType) =>
    scope === "P" && t.needRevision
      ? "P System에서 쓸 수 없음"
      : !t.userDefined && used.has(t.typeCode)
        ? "이미 있음"
        : null;
  const nameError = named.name ? zoneNameError(state, named.name.trim(), { kind: "item" }) : null;
  const ready =
    type && (!type.userDefined || (named.name.trim() && named.key.trim() && !nameError));
  return (
    <Modal
      open
      title="Item별 Input Group 추가"
      okText="추가"
      cancelText="취소"
      okButtonProps={{ disabled: !ready }}
      onOk={() =>
        type &&
        onAdd(
          type.userDefined
            ? {
                sectionKey: named.key.trim(),
                name: named.name.trim(),
                subcatType: type.typeCode,
                keyFollowsName: !named.edited,
              }
            : {
                sectionKey: keyFromName(type.typeCode, "sec_", taken),
                name: type.typeName,
                subcatType: type.typeCode,
                keyFollowsName: false,
              },
        )
      }
      onCancel={onCancel}
    >
      <Form layout="vertical">
        <Form.Item
          label="Item Type"
          htmlFor="new-grp-subcat"
          extra={
            <>
              원하는 Item Type이 없으면 <Link to="/admin/settings?tab=subcat">기준 정보</Link>
              에서 추가하세요.
            </>
          }
        >
          <Select
            id="new-grp-subcat"
            value={typeCode}
            onChange={setTypeCode}
            placeholder="Item을 무엇으로 나눌지 고르세요"
            options={lookups.subcatTypes.map((t) => {
              const reason = whyNot(t);
              return {
                value: t.typeCode,
                title: t.typeName,
                disabled: reason != null,
                label: (
                  <Space size={4}>
                    {t.typeName}
                    {reason && <Tag>{reason}</Tag>}
                  </Space>
                ),
              };
            })}
          />
        </Form.Item>
        {type?.userDefined && (
          <>
            <Form.Item
              label="이름"
              htmlFor="new-grp-name"
              validateStatus={nameError ? "error" : undefined}
              help={nameError}
            >
              <Input
                id="new-grp-name"
                value={named.name}
                onChange={(e) => named.setName(e.target.value)}
              />
            </Form.Item>
            <Form.Item
              label="Section Key"
              htmlFor="new-grp-key"
              extra={<KeyHelp kind="section" value={named.key} />}
            >
              <Input
                id="new-grp-key"
                value={named.key}
                onChange={(e) => named.setKey(e.target.value)}
              />
            </Form.Item>
          </>
        )}
      </Form>
    </Modal>
  );
}

function AddInputDialog({
  lookups,
  taken,
  onAdd,
  onCancel,
}: {
  lookups: Lookups;
  taken: Set<string>;
  onAdd: (i: { inputKey: string; type: InputType; label: string; keyFollowsName: boolean }) => void;
  onCancel: () => void;
}) {
  const labelled = useSuggestedKey((l) => keyFromName(l, "in_", taken));
  const [type, setType] = useState<InputType>("TEXT");
  return (
    <Modal
      open
      title="Input 추가"
      okText="추가"
      cancelText="취소"
      okButtonProps={{ disabled: !labelled.key.trim() || !labelled.name.trim() }}
      onOk={() =>
        onAdd({
          inputKey: labelled.key.trim(),
          type,
          label: labelled.name.trim(),
          keyFollowsName: !labelled.edited,
        })
      }
      onCancel={onCancel}
    >
      <Form layout="vertical">
        <Form.Item label="라벨" htmlFor="new-in-label">
          <Input
            id="new-in-label"
            value={labelled.name}
            onChange={(e) => labelled.setName(e.target.value)}
          />
        </Form.Item>
        <Form.Item label="타입" htmlFor="new-in-type">
          <Select
            id="new-in-type"
            value={type}
            onChange={setType}
            options={(lookups.codes.INPUT_TYPE ?? []).map((c) => ({
              value: c.code,
              label: c.name,
              title: c.name,
            }))}
          />
        </Form.Item>
        <Form.Item
          label="Input Key"
          htmlFor="new-in-key"
          extra={<KeyHelp kind="input" value={labelled.key} />}
        >
          <Input
            id="new-in-key"
            value={labelled.key}
            onChange={(e) => labelled.setKey(e.target.value)}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
