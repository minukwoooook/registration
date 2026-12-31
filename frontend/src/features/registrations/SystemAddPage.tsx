import { RightOutlined, SearchOutlined } from "@ant-design/icons";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Input,
  Radio,
  Segmented,
  Modal,
  Select,
  Space,
  Spin,
  Table,
  Typography,
  message,
} from "antd";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { ApiError, apiFetch, type ErrorField } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type {
  CreateResult,
  Form,
  Hub,
  RegistrationPlan,
  Revision,
  SystemCandidate,
  ValuesPatch,
} from "../../api/types";
import { C, STATE, TITLE } from "../../app/theme";
import { useLeaveGuard } from "../../app/useLeaveGuard";
import { PredecessorBadges } from "../../components/PredecessorBadges";
import { ProjectHubLink } from "../../components/ProjectHubLink";
import { alarmText, reasonText } from "../../components/recommendText";
import { StatusBadge } from "../../components/StatusBadge";
import { HINT, normalize, useRevisionCandidates } from "../projects/revisionCandidates";
import { SystemGroupFilter } from "../systems/SystemGroupFilter";
import { groupMatches, inGroup } from "../systems/systemGroup";
import { InputForm } from "./InputForm";
import { PredecessorDialog } from "./PredecessorDialog";
import { apiRuntime } from "./runtime";

// Scope in the PM's words (spec.md → System 선택): P is registered once, PR per Revision.
const SCOPE_LABEL: Record<string, string> = { P: "Per Project", PR: "Per Revision" };

// The one place that builds the System candidates request, so a cache key always maps to the
// same URL (no Revision = the Systems of the whole Project, never `revisionId=null`).
const candidatesOptions = (projectId: number, revisionId: number | null) =>
  queryOptions({
    queryKey: ["system-candidates", projectId, revisionId],
    queryFn: () =>
      apiFetch<SystemCandidate[]>(
        `/projects/${projectId}/system-candidates${revisionId != null ? `?revisionId=${revisionId}` : ""}`,
      ),
  });

// The one place that builds the plan request, so S4 can fetch it right after adding a Revision
// and the row's query reads the same cache entry.
const planOptions = (projectId: number, systemId: number, revisionId: number | null) =>
  queryOptions({
    queryKey: ["registration-plan", projectId, { systemId, revision: revisionId }],
    queryFn: () =>
      apiFetch<RegistrationPlan>("/registration-plans", {
        method: "POST",
        body: { systemId, projectId, revisionId },
      }),
  });

const where = (hub: Hub, revision: number | null) => {
  const rev = hub.revisions.find((r) => r.id === revision)?.name;
  return `${hub.project.displayName} (${hub.project.code})${rev ? ` / ${rev}` : ""}`;
};

/** A plan step: one System in one Revision (P: none). A PR predecessor of a P System is a step
 * per Revision (spec.md → PR 선행 → P 후행). */
type Step = { systemId: number; revisionId: number | null };

/** `plan` in the URL: `systemId:revisionId` for PR, `systemId` for P (screens.md → S4). */
const stepKey = (s: Step) =>
  s.revisionId != null ? `${s.systemId}:${s.revisionId}` : String(s.systemId);

/** Whether the hub already holds a Registration for the step (a step saved earlier). */
function registeredIn(hub: Hub, s: Step): boolean {
  if (s.revisionId == null)
    return hub.commonSystems.some((c) => c.systemId === s.systemId && c.registrationId != null);
  return [...hub.revisionMatrix, ...hub.recommendedOnly].some(
    (r) => r.systemId === s.systemId && r.cells[String(s.revisionId)]?.registrationId != null,
  );
}

// S4 System 추가 (/projects/:pid/systems/new?revision=&system=&plan=&step=), canvas "S4 System
// 추가": one System table; the picked row opens its settings right below it, then [정보 입력으로 →]
// opens the input step (no Registration yet), whose save creates it and opens S5. With missing
// predecessors the plan (steps, predecessors first) and the current step live in the URL, so a
// reload resumes (spec.md → 선행 System 순차 등록).
export function SystemAddPage() {
  const pid = Number(useParams().pid);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const revision = params.get("revision") ? Number(params.get("revision")) : null;
  const target = params.get("system") ? Number(params.get("system")) : null;
  const tokens = params.get("plan")?.split(",").filter(Boolean) ?? null;
  const step = Math.min(Number(params.get("step") ?? 0), (tokens?.length ?? 1) - 1);
  const hub = useQuery({
    queryKey: ["hub", pid],
    queryFn: () => apiFetch<Hub>(`/projects/${pid}/hub`),
  });
  const candidates = useQuery(candidatesOptions(pid, revision));
  if (!hub.data || !candidates.data) return <Spin />;
  const scopeOf = (id: number) => candidates.data.find((c) => c.systemId === id)?.scope;
  // A step without a Revision of its own (an older URL) is in the URL's Revision if PR.
  const plan: Step[] | null =
    tokens?.map((t) => {
      const [sid, rev] = t.split(":").map(Number);
      const revisionId = rev ? rev : scopeOf(sid) === "PR" ? revision : null;
      return { systemId: sid, revisionId };
    }) ?? null;
  const systemId = plan ? plan[step].systemId : target;
  const chosen = candidates.data.find((c) => c.systemId === systemId);
  const stepRev = chosen?.scope !== "PR" ? null : plan ? plan[step].revisionId : revision;
  const inputStep = chosen && (chosen.scope === "P" || stepRev);
  const nameOf = (id: number) => candidates.data.find((c) => c.systemId === id)?.name ?? `#${id}`;
  const revName = (id: number | null) => hub.data.revisions.find((r) => r.id === id)?.name;
  const goPlan = (steps: Step[], at: number) =>
    setParams({
      system: String(target),
      ...(revision ? { revision: String(revision) } : {}),
      plan: steps.map(stepKey).join(","),
      step: String(at),
    });
  const last = !plan || step === plan.length - 1;
  // A step shows its Revision only when it differs from the URL's.
  const stepName = (s: Step) =>
    s.revisionId != null && s.revisionId !== revision
      ? `${nameOf(s.systemId)} (${revName(s.revisionId)})`
      : nameOf(s.systemId);

  return (
    <Space orientation="vertical" size={14} style={{ width: "100%" }}>
      <ProjectHubLink projectId={pid} name={hub.data.project.displayName} />
      {plan && inputStep && (
        <PlanSteps
          steps={plan.map((s) => ({ name: stepName(s), registered: registeredIn(hub.data, s) }))}
          current={step}
        />
      )}
      {inputStep ? (
        <InputStep
          key={`${chosen.systemId}:${stepRev}`}
          projectId={pid}
          system={chosen}
          revisionId={stepRev}
          where={where(hub.data, stepRev)}
          predecessorStep={!last}
          why={
            plan && !last
              ? `You chose to add ${nameOf(plan[plan.length - 1].systemId)}. First, enter ${stepName(plan[step])}, which you're adding with it (${step + 1}/${plan.length}).`
              : null
          }
          onBack={() => setParams(revision ? { revision: String(revision) } : {})}
          onExclude={() =>
            goPlan(
              plan!.filter((_, i) => i !== step),
              step,
            )
          }
          onDone={(regId, saved) =>
            last
              ? navigate(`/registrations/${regId}`, { state: { saved } })
              : goPlan(plan!, step + 1)
          }
        />
      ) : (
        <Picker
          hub={hub.data}
          candidates={candidates.data}
          revision={revision}
          target={target}
          onNext={(s, rev, order) =>
            setParams({
              system: String(s),
              ...(rev ? { revision: String(rev) } : {}),
              ...(order.length > 1 ? { plan: order.map(stepKey).join(","), step: "0" } : {}),
            })
          }
        />
      )}
    </Space>
  );
}

const dot = (state: "done" | "current" | "next"): React.CSSProperties => ({
  width: 20,
  height: 20,
  borderRadius: 10,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  fontSize: 12,
  fontWeight: 700,
  boxSizing: "border-box",
  ...(state === "done"
    ? { background: C.primary, color: "#fff" }
    : state === "current"
      ? { background: "#fff", color: C.primary, border: `2px solid ${C.primary}` }
      : { background: "#fff", color: C.faint, border: `1px solid ${C.offLine}` }),
});

/** The 하위 단계 줄 of a plan: `[✓ Z (선행)] → [2 A (선행)] → [3 B]` (canvas S5). */
function PlanSteps({
  steps,
  current,
}: {
  steps: { name: string; registered: boolean }[];
  current: number;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "10px 14px",
        background: "#fff",
        border: `1px solid ${C.line}`,
        borderRadius: 8,
      }}
    >
      <Typography.Text type="secondary" id="plan-steps">
        Adding together
      </Typography.Text>
      <ol
        aria-labelledby="plan-steps"
        style={{ display: "flex", gap: 10, margin: 0, padding: 0, listStyle: "none" }}
      >
        {steps.map((s, i) => (
          <li key={i} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={dot(s.registered ? "done" : i === current ? "current" : "next")}>
              {s.registered ? "✓" : i + 1}
            </span>
            {i === current ? <b>{s.name}</b> : s.name}
            {i < steps.length - 1 && " (predecessor)"}
          </li>
        ))}
      </ol>
    </div>
  );
}

type Filter = { q: string; scope: string; group: string; view: "ALL" | "REC" };

/** The status cell: a registered one's badge (S5 link, [해제] if off), else 추가 전 and why it is
 * recommended (spec.md → 추천 사유 문구; alarms in the PM-action orange, red once past). */
function StatusCell({
  candidate: c,
  onReactivate,
}: {
  candidate: SystemCandidate;
  onReactivate: () => void;
}) {
  if (c.registrationId)
    return (
      <Space size={6}>
        <Link
          to={`/registrations/${c.registrationId}`}
          style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
        >
          <StatusBadge status={c.status!} />
          <RightOutlined aria-hidden style={{ fontSize: 10 }} />
        </Link>
        {c.status === "DEACTIVATED" && (
          <Button
            size="small"
            aria-label={`Reactivate ${c.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onReactivate();
            }}
          >
            Reactivate
          </Button>
        )}
      </Space>
    );
  return (
    <div>
      <Typography.Text type="secondary">Not added</Typography.Text>
      {c.recommend.map((r) => {
        const late = (r.daysLeft ?? 0) < 0;
        return (
          <div
            key={r.kind}
            style={{
              marginTop: 4,
              fontSize: 11,
              ...(r.kind === "ALARM_DUE"
                ? { color: late ? C.required : STATE.need.fg, fontWeight: 700 }
                : { color: C.primary }),
            }}
          >
            {r.kind === "ALARM_DUE" ? alarmText(r) : reasonText(r)}
          </div>
        );
      })}
    </div>
  );
}

function Picker({
  hub,
  candidates,
  revision,
  target,
  onNext,
}: {
  hub: Hub;
  candidates: SystemCandidate[];
  revision: number | null;
  /** The System a link named (`?system=`): picked and opened in its row. */
  target: number | null;
  /** `order`: the steps to register, predecessors first, the picked one last. */
  onNext: (systemId: number, revision: number | null, order: Step[]) => void;
}) {
  const recommended = candidates.filter((c) => !c.registrationId && c.recommend.length > 0);
  // Every filter narrows the whole list (screens.md → S4).
  const visible = (f: Filter) =>
    candidates
      .filter(
        (c) =>
          (f.view === "ALL" || recommended.includes(c)) &&
          c.name.toLowerCase().includes(f.q.trim().toLowerCase()) &&
          (f.scope === "ALL" || c.scope === f.scope) &&
          inGroup(c.group, f.group),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  const [filter, setFilter] = useState<Filter>({ q: "", scope: "ALL", group: "", view: "ALL" });
  const rows = visible(filter);
  const groups = groupMatches(
    [...new Set(candidates.flatMap((c) => (c.group ? [c.group] : [])))],
    "",
  );
  const [picked, setPicked] = useState<number | null>(() =>
    candidates.some((c) => c.systemId === target && !c.registrationId) ? target : null,
  );
  const [announce, setAnnounce] = useState("");
  const [planRev, setPlanRev] = useState<number | null>(revision);
  // A Revision not created yet: a New candidate, or a name typed under "Type a new Revision" (screens.md → S4).
  const [newRev, setNewRev] = useState<{ name: string; other: boolean } | null>(null);
  const newName = newRev ? normalize(newRev.name) : "";
  // A pick the new filter hides is dropped, so no hidden System goes on to the input step.
  const refilter = (patch: Partial<Filter>) => {
    const next = { ...filter, ...patch };
    setFilter(next);
    if (picked != null && !visible(next).some((c) => c.systemId === picked)) {
      setPicked(null);
      setAnnounce("Cleared the selection because the System is filtered out.");
    }
  };
  const choose = (c: SystemCandidate) => {
    if (c.registrationId || picked === c.systemId) return;
    setPicked(c.systemId);
    setAnnounce(
      c.scope === "PR"
        ? `${c.name} selected. Choose a Revision just below.`
        : `${c.name} selected. Continue to Enter details just below.`,
    );
  };
  const pick = candidates.find((c) => c.systemId === picked);
  const isNew = pick?.scope === "PR" && newRev != null;
  const needsRev = pick?.scope === "PR" && planRev == null && !newName;
  const plan = useQuery({
    ...planOptions(hub.project.id, pick?.systemId ?? 0, pick?.scope === "PR" ? planRev : null),
    // A new Revision is judged once it exists, on [Enter details →].
    enabled: pick != null && !needsRev && !isNew,
  });
  const [asking, setAsking] = useState(false); // the predecessor dialog of [정보 입력으로 →]
  const predecessors = plan.data?.steps.slice(0, -1) ?? [];
  // A dialog line: the Revision is always on it, as a P pick has its PR predecessors per Revision.
  const lineOf = (s: Step & { systemName: string }) => {
    const rev = hub.revisions.find((r) => r.id === s.revisionId)?.name;
    return {
      key: stepKey(s),
      name: s.systemName,
      label: rev ? `${s.systemName} (${rev})` : s.systemName,
    };
  };
  // The picked PR System in the picked Revision: a new Revision already holds its Default Systems,
  // and the table only knows the Revision in the URL.
  const inRevision = useQuery({
    ...candidatesOptions(hub.project.id, planRev),
    enabled: pick?.scope === "PR" && planRev != null,
  });
  const checking = pick?.scope === "PR" && planRev != null && inRevision.isFetching;
  const existing =
    pick?.scope === "PR"
      ? inRevision.data?.find((c) => c.systemId === pick.systemId && c.registrationId != null)
      : undefined;
  const existingOff = existing?.status === "DEACTIVATED";
  const qc = useQueryClient();
  const navigate = useNavigate();
  const reactivate = useMutation({
    mutationFn: (regId: number) =>
      apiFetch(`/registrations/${regId}/reactivate`, { method: "POST" }),
    onSuccess: (_, regId) => {
      qc.invalidateQueries({ queryKey: ["system-candidates"] });
      navigate(`/registrations/${regId}`);
    },
  });
  const askReactivate = (c: SystemCandidate) =>
    Modal.confirm({
      title: "Reactivate this System?",
      content: `${c.name}: deactivated${c.deactivatedBy ? ` by ${c.deactivatedBy}` : ""}${
        c.deactivatedAt ? ` on ${c.deactivatedAt.slice(0, 10)}` : ""
      }. Reactivate and enter details?`,
      okText: "Reactivate and enter",
      cancelText: "Cancel",
      onOk: () => reactivate.mutateAsync(c.registrationId!),
    });
  const revName = hub.revisions.find((r) => r.id === planRev)?.name;
  const revCandidates = useRevisionCandidates({
    projectId: hub.project.id,
    projectCode: hub.project.code,
    fromErp: hub.project.source === "ERP",
    added: hub.revisions.map((r) => r.name),
  });
  const offered = revCandidates.options.filter((o) => !revCandidates.taken.has(o.name));
  const addRev = useMutation({
    mutationFn: (name: string) =>
      apiFetch<Revision>(`/projects/${hub.project.id}/revisions`, {
        method: "POST",
        body: { name },
      }),
  });
  const [revError, setRevError] = useState<string>();
  // [Enter details →] with the System's Registration, its predecessors or neither.
  const proceed = (
    c: SystemCandidate,
    rev: number | null,
    found: SystemCandidate | undefined,
    steps: Step[],
  ) => {
    if (found) {
      navigate(`/registrations/${found.registrationId}`, { state: { autoRegistered: true } });
      return;
    }
    if (steps.length > 1) setAsking(true);
    else onNext(c.systemId, rev, steps);
  };
  // A new Revision is created on [Enter details →], then judged like a picked one.
  const addAndProceed = async (c: SystemCandidate) => {
    setRevError(undefined);
    try {
      const created = await addRev.mutateAsync(newName);
      qc.invalidateQueries({ queryKey: ["hub", hub.project.id] });
      qc.invalidateQueries({ queryKey: ["system-candidates"] });
      setNewRev(null);
      setPlanRev(created.id);
      setAnnounce(`Added ${created.name}.`);
      const inNew = await qc.fetchQuery(candidatesOptions(hub.project.id, created.id));
      const found = inNew.find((x) => x.systemId === c.systemId && x.registrationId != null);
      if (found?.status === "DEACTIVATED") return; // the row now offers [Reactivate]
      const p = found
        ? null
        : await qc.fetchQuery(planOptions(hub.project.id, c.systemId, created.id));
      proceed(c, created.id, found, p?.steps ?? []);
    } catch (e) {
      setRevError(e instanceof Error ? e.message : "Couldn't add the Revision");
    }
  };
  const project = hub.project.displayName;

  // The settings under the picked row (screens.md → S4 행 안 추가 설정).
  const settings = (c: SystemCandidate) => (
    <div
      role="region"
      aria-label={`Settings for adding ${c.name}`}
      className="reg-pick-settings"
      style={{ whiteSpace: "normal" }}
    >
      {c.scope === "P" ? (
        <div style={{ fontSize: 12, color: C.textSub }}>
          Added once for the whole Project. No Revision needed.
        </div>
      ) : (
        <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <legend style={{ padding: 0, marginBottom: 9, fontSize: 12, fontWeight: 600 }}>
            Choose a Revision
            <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 400, color: C.muted }}>
              Pick the Revision to add this System to.
            </span>
          </legend>
          <Radio.Group
            aria-label="Revision"
            value={
              planRev ?? (newRev ? (newRev.other ? "other" : `new:${newRev.name}`) : undefined)
            }
            onChange={(e) => {
              const v = e.target.value as number | string;
              setRevError(undefined);
              if (typeof v === "number") {
                setPlanRev(v);
                setNewRev(null);
              } else {
                setPlanRev(null);
                setNewRev(
                  v === "other" ? { name: "", other: true } : { name: v.slice(4), other: false },
                );
              }
            }}
          >
            <Space wrap size={[16, 6]}>
              {hub.revisions.map((r) => (
                <Radio key={r.id} value={r.id}>
                  {r.name}
                </Radio>
              ))}
              {offered.map((o) => (
                <Radio key={o.name} value={`new:${o.name}`}>
                  {o.name}
                  {o.erpName !== o.name && ` (PLM ${o.erpName})`}{" "}
                  <span style={{ color: C.muted }}>· New</span>
                </Radio>
              ))}
              <Radio value="other">Type a new Revision</Radio>
            </Space>
          </Radio.Group>
          {newRev?.other && (
            <div style={{ marginTop: 10 }}>
              <label
                htmlFor="s4-rev-name"
                style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 6 }}
              >
                Revision name
              </label>
              <Input
                id="s4-rev-name"
                autoFocus
                placeholder="e.g. EVT2"
                autoComplete="off"
                style={{ width: 240 }}
                value={newRev.name}
                onChange={(e) => setNewRev({ name: e.target.value, other: true })}
              />
              <div style={{ marginTop: 5, color: C.muted, fontSize: 11 }}>{HINT}</div>
            </div>
          )}
        </fieldset>
      )}
      {!needsRev && (
        // The notice comes with the plan: keep its room so the row does not jump.
        <div style={{ marginTop: 12, minHeight: plan.data ? undefined : 18 }}>
          {plan.data && (
            <PredecessorNotice
              predecessors={predecessors}
              unavailable={plan.data.unavailable}
              noRevision={plan.data.noRevision}
            />
          )}
        </div>
      )}
      <div
        style={{
          marginTop: 14,
          display: "flex",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "10px 14px",
        }}
      >
        <Button
          type="primary"
          disabled={needsRev || checking || existingOff || (!existing && !plan.data && !isNew)}
          loading={addRev.isPending}
          onClick={() => {
            if (isNew) {
              void addAndProceed(c);
              return;
            }
            if (!existing && !plan.data) return;
            proceed(c, c.scope === "PR" ? planRev : null, existing, plan.data?.steps ?? []);
          }}
        >
          Enter details →
        </Button>
        {needsRev ? (
          <Typography.Text style={{ color: C.incText, fontSize: 12 }}>
            Choose a Revision first
          </Typography.Text>
        ) : revError ? (
          <Typography.Text type="danger" style={{ fontSize: 12 }}>
            {revError}
          </Typography.Text>
        ) : existingOff && existing ? (
          <Space size={8}>
            <Typography.Text style={{ color: C.incText, fontSize: 12 }}>
              Deactivated for this Revision
            </Typography.Text>
            <Button size="small" onClick={() => askReactivate(existing)}>
              Reactivate
            </Button>
          </Space>
        ) : (
          <Typography.Text style={{ color: C.textSub, fontSize: 12 }}>
            {c.scope !== "PR"
              ? `${project} · Per Project`
              : isNew
                ? `Adding to ${project} · ${newName} (new Revision)`
                : `Adding to ${project} · ${revName}`}
          </Typography.Text>
        )}
      </div>
    </div>
  );

  return (
    <>
      <div className="reg-card-head" style={{ gap: 12 }}>
        <Typography.Title level={1} style={TITLE}>
          Add System
        </Typography.Title>
        <Typography.Text type="secondary">{where(hub, revision)}</Typography.Text>
      </div>
      <Typography.Text
        type="secondary"
        style={{ display: "block", fontSize: 12, margin: "6px 0 14px" }}
      >
        Choose a System to add, and a Revision for per-Revision Systems. [Enter details] opens the
        form; the System is added when you save.
      </Typography.Text>
      <section className="reg-panel" aria-labelledby="s4-systems">
        <div className="reg-panel-top">
          <span className="reg-card-head">
            <Typography.Title
              level={2}
              id="s4-systems"
              className="reg-nowrap"
              style={{ margin: 0, fontSize: 14 }}
            >
              Systems
            </Typography.Title>
            <span className="reg-panel-meta">{candidates.length}</span>
          </span>
          <Segmented
            size="small"
            className="reg-nowrap"
            value={filter.view}
            onChange={(v) => refilter({ view: v as Filter["view"] })}
            options={[
              { value: "ALL", label: `All ${candidates.length}` },
              { value: "REC", label: `Recommended ${recommended.length}` },
            ]}
          />
        </div>
        <div className="reg-filters" role="search" aria-label="Search and filter Systems">
          <Input
            className="reg-search"
            prefix={<SearchOutlined aria-hidden style={{ color: C.muted }} />}
            aria-label="Search System name"
            placeholder="Search System name"
            allowClear
            value={filter.q}
            onChange={(e) => refilter({ q: e.target.value })}
          />
          <Select
            aria-label="Scope"
            style={{ width: 150 }}
            value={filter.scope}
            onChange={(v: string) => refilter({ scope: v })}
            options={[
              { value: "ALL", label: "All scopes", title: "All scopes" },
              { value: "P", label: SCOPE_LABEL.P, title: SCOPE_LABEL.P },
              { value: "PR", label: SCOPE_LABEL.PR, title: SCOPE_LABEL.PR },
            ]}
          />
          <SystemGroupFilter
            groups={groups}
            value={filter.group}
            onChange={(v) => refilter({ group: v })}
          />
        </div>
        <Table
          className="reg-pick-table"
          rowKey="systemId"
          size="small"
          bordered={false}
          pagination={false}
          scroll={{ x: "max-content" }}
          dataSource={rows}
          locale={{
            emptyText: (
              <div style={{ padding: "40px 0", color: C.textSub, fontSize: 12 }}>
                No Systems match.
                <div style={{ marginTop: 5, color: C.muted }}>
                  Try another System name, scope or group filter.
                </div>
              </div>
            ),
          }}
          expandable={{
            expandedRowKeys: picked != null ? [picked] : [],
            expandedRowRender: settings,
            showExpandColumn: false,
            expandedRowClassName: () => "reg-pick-expanded",
          }}
          rowClassName={(c) =>
            c.registrationId ? "reg-pick-done" : c.systemId === picked ? "reg-pick-selected" : ""
          }
          onRow={(c) => ({
            style: { cursor: "pointer" },
            onClick: (e) => {
              // A link or button in the row does its own thing.
              if ((e.target as HTMLElement).closest("a, button")) return;
              if (c.registrationId) navigate(`/registrations/${c.registrationId}`);
              else choose(c);
            },
          })}
          columns={[
            {
              key: "pick",
              width: 36,
              render: (_, c) =>
                c.registrationId ? null : (
                  <Radio
                    aria-label={`Select ${c.name}`}
                    checked={picked === c.systemId}
                    onChange={() => choose(c)}
                  />
                ),
            },
            {
              title: "System · Description",
              key: "name",
              render: (_, c) => (
                <div>
                  <b style={{ fontSize: 13 }}>{c.name}</b>
                  {c.description && (
                    <Typography.Text
                      type="secondary"
                      style={{
                        display: "block",
                        maxWidth: 320,
                        whiteSpace: "normal",
                        fontSize: 11,
                      }}
                    >
                      {c.description}
                    </Typography.Text>
                  )}
                </div>
              ),
            },
            {
              title: "System Group",
              key: "group",
              render: (_, c) =>
                c.group ?? <Typography.Text type="secondary">Ungrouped</Typography.Text>,
            },
            { title: "Owners", key: "owners", render: (_, c) => c.ownerNames.join(", ") || "─" },
            {
              title: "Predecessors",
              key: "predecessors",
              render: (_, c) =>
                c.predecessors.map((p) => p.name).join(", ") || (
                  <Typography.Text type="secondary">None</Typography.Text>
                ),
            },
            {
              title: "Scope",
              key: "scope",
              render: (_, c) => (
                <span
                  style={{
                    padding: "0 6px",
                    borderRadius: 4,
                    background: C.chipBg,
                    fontSize: 11,
                    fontWeight: 600,
                    whiteSpace: "nowrap",
                  }}
                >
                  {SCOPE_LABEL[c.scope]}
                </span>
              ),
            },
            {
              title:
                revision || candidates.every((c) => c.scope === "P") ? "This Revision" : "Status",
              key: "status",
              render: (_, c) => <StatusCell candidate={c} onReactivate={() => askReactivate(c)} />,
            },
          ]}
        />
        <div className="reg-panel-bottom">
          <span role="status">{`Showing ${rows.length} of ${candidates.length}`}</span>
          <span>Sorted by name · Continue right below the System you select.</span>
        </div>
      </section>
      <span className="reg-sr-only" role="status">
        {announce}
      </span>
      {asking && pick && plan.data && (
        <PredecessorDialog
          projectName={hub.project.displayName}
          target={lineOf(plan.data.steps.at(-1)!)}
          predecessors={predecessors.map(lineOf)}
          unavailable={plan.data.unavailable.map((u) => ({
            name: u.systemName,
            reason: UNAVAILABLE_SHORT[u.reason] ?? u.reason,
          }))}
          onCancel={() => setAsking(false)}
          onConfirm={(left) => {
            setAsking(false);
            onNext(
              pick.systemId,
              pick.scope === "PR" ? planRev : null,
              plan.data.steps.filter((s) => !left.has(stepKey(s))),
            );
          }}
        />
      )}
    </>
  );
}

const UNAVAILABLE: Record<string, string> = {
  NOT_PUBLISHED: "Can't add it too: not published yet",
  NOT_IN_USE: "Can't add it too: retired",
};

const UNAVAILABLE_SHORT: Record<string, string> = {
  NOT_PUBLISHED: "Not published",
  NOT_IN_USE: "Retired",
};

/** In the picked row's settings: the predecessors not added yet (the dialog on [정보 입력으로 →]
 * asks about them) and those that cannot be added. Read only, nothing to choose here. */
function PredecessorNotice({
  predecessors,
  unavailable,
  noRevision,
}: {
  predecessors: RegistrationPlan["steps"];
  unavailable: RegistrationPlan["unavailable"];
  noRevision: RegistrationPlan["noRevision"];
}) {
  const names = [...new Set(predecessors.map((p) => p.systemName))];
  return (
    <>
      {names.length > 0 && (
        <Typography.Text type="secondary" style={{ display: "block", fontSize: 12 }}>
          {`Predecessor ${names.join("/")} isn't added yet. You'll be asked whether to add it when you click Enter details.`}
        </Typography.Text>
      )}
      {noRevision.map((n) => (
        <Typography.Text
          key={n.systemId}
          type="secondary"
          style={{ display: "block", marginTop: 6, fontSize: 12 }}
        >
          {`${n.systemName} is a per-Revision System. Add it for each Revision once Revisions exist.`}
        </Typography.Text>
      ))}
      {unavailable.map((u) => (
        <Typography.Text
          key={u.systemId}
          type="secondary"
          style={{ display: "block", marginTop: 6, fontSize: 12 }}
        >
          {`${u.systemName}: ${UNAVAILABLE[u.reason] ?? u.reason}`}
        </Typography.Text>
      ))}
    </>
  );
}

export function InputStep({
  projectId,
  system,
  revisionId,
  revisionName,
  where,
  predecessorStep,
  why,
  notice,
  onBack,
  onExclude,
  onDone,
  onConflict,
}: {
  projectId: number;
  system: Pick<SystemCandidate, "systemId" | "name">;
  revisionId: number | null;
  /** A Revision not added yet (S5-E popup, revisionId null): the save adds it (ADR-0037). */
  revisionName?: string;
  where: string;
  /** A predecessor step of a plan: [이 System 제외] [나중에 입력] [저장하고 다음]. */
  predecessorStep: boolean;
  /** On a predecessor step: why this System comes up before the one the PM picked. */
  why: string | null;
  /** A line above the form, after "아직 저장 전입니다" (S5-E: the Revision the save adds). */
  notice?: string;
  /** [← System 선택]; none in a System page popup (S5-E). */
  onBack?: () => void;
  onExclude?: () => void;
  /** After the Registration is created: the next step, or its S5 (which shows `saved`). */
  onDone: (regId: number, saved: { status: string; missingCount: number }) => void;
  /** A 409 on save (S5-E: someone may have added it meanwhile); otherwise its message shows. */
  onConflict?: (e: ApiError) => void;
}) {
  const lookups = useLookups();
  const qc = useQueryClient();
  const [errors, setErrors] = useState<ErrorField[]>([]);
  const [dirty, setDirty] = useState(false);
  const [created, setCreated] = useState<CreateResult | null>(null);
  useLeaveGuard(dirty && created == null);
  // Move on once the guard is released (a navigate in the same tick would still be blocked).
  useEffect(() => {
    if (created != null)
      onDone(created.id, { status: created.status, missingCount: created.missingCount });
  }, [created]); // eslint-disable-line react-hooks/exhaustive-deps -- once per creation
  const form = useQuery({
    queryKey: ["new-form", system.systemId, projectId, revisionId, revisionName],
    queryFn: () =>
      apiFetch<Form>(
        `/systems/${system.systemId}/new-form?projectId=${projectId}${revisionId ? `&revisionId=${revisionId}` : ""}${revisionName ? `&revisionName=${encodeURIComponent(revisionName)}` : ""}`,
      ),
  });
  const create = useMutation({
    meta: { silent: true },
    // patch undefined: [나중에 입력], created with its defaults (and Link/Prefill) only.
    mutationFn: (patch?: ValuesPatch) =>
      revisionName
        ? apiFetch<CreateResult>("/embed/registrations", {
            method: "POST",
            body: { systemId: system.systemId, projectId, revisionName, ...patch },
          })
        : apiFetch<CreateResult>("/registrations", {
            method: "POST",
            body: {
              systemId: system.systemId,
              projectId,
              revisionId,
              ...(predecessorStep ? { origin: "PREDECESSOR" } : {}),
              ...patch,
            },
          }),
    onSuccess: (r) => {
      if (r.warnings.length)
        message.warning(`Skipped ${r.warnings.length} default values that aren't in the options`);
      if (r.invalidated.length)
        message.warning(
          `Added. ${r.invalidated.length} checks failed verification and were unticked.`,
        );
      qc.invalidateQueries({ queryKey: ["system-candidates"] });
      qc.invalidateQueries({ queryKey: ["hub", projectId] }); // the plan's ✓ (registeredIn)
      setCreated(r);
    },
    onError: (e) => {
      if (onConflict && e instanceof ApiError && e.status === 409) onConflict(e);
      else if (e instanceof ApiError && e.fields.length) setErrors(e.fields);
      else message.error(e.message);
    },
  });
  if (!form.data || !lookups.data) return <Spin />;
  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Typography.Title level={1} style={TITLE}>
          {system.name}
        </Typography.Title>
        <Typography.Text type="secondary">{where}</Typography.Text>
        <PredecessorBadges
          predecessors={form.data.predecessors ?? []}
          projectId={projectId}
          revisionId={revisionId}
          addable={false}
        />
        <span style={{ flexGrow: 1 }} />
        {onBack && <Button onClick={onBack}>← Choose System</Button>}
      </div>
      {why && <Typography.Text>{why}</Typography.Text>}
      <Typography.Text style={{ color: C.incText, fontSize: 12 }}>
        Not saved yet. The System is added when you save.
      </Typography.Text>
      {notice && (
        <Typography.Text style={{ color: C.incText, fontSize: 12 }}>{notice}</Typography.Text>
      )}
      <InputForm
        form={form.data}
        subcatTypes={lookups.data.subcatTypes}
        saving={create.isPending}
        errors={errors}
        onDirtyChange={setDirty}
        saveLabel={predecessorStep ? "Save and next" : "Save and add"}
        saveUnchanged
        extraActions={
          predecessorStep && (
            <>
              <Button onClick={onExclude}>Skip this System</Button>
              <Button loading={create.isPending} onClick={() => create.mutate(undefined)}>
                Enter later
              </Button>
            </>
          )
        }
        runtime={apiRuntime({
          systemId: system.systemId,
          versionId: form.data.versionId,
          projectId,
          revisionId,
          ...(revisionName ? { revisionName } : {}),
        })}
        onSave={(patch) => create.mutate(patch)}
      />
    </Space>
  );
}
