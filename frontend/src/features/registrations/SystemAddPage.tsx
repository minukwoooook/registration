import { DownOutlined, RightOutlined } from "@ant-design/icons";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Card,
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
  SystemCandidate,
  ValuesPatch,
} from "../../api/types";
import { C, STATE, TITLE } from "../../app/theme";
import { useLeaveGuard } from "../../app/useLeaveGuard";
import { josa } from "../../components/josa";
import { PredecessorBadges } from "../../components/PredecessorBadges";
import { alarmText, reasonText } from "../../components/recommendText";
import { StatusBadge } from "../../components/StatusBadge";
import { RevisionAddDialog } from "../projects/RevisionAddDialog";
import { SystemGroupFilter } from "../systems/SystemGroupFilter";
import { groupMatches, inGroup } from "../systems/systemGroup";
import { InputForm } from "./InputForm";
import { PredecessorDialog } from "./PredecessorDialog";
import { apiRuntime } from "./runtime";

// Scope in the PM's words (spec.md → System 선택): P is registered once, PR per Revision.
const SCOPE_LABEL: Record<string, string> = { P: "Project 공통", PR: "Revision별" };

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

const where = (hub: Hub, revision: number | null, withCode = true) => {
  const rev = hub.revisions.find((r) => r.id === revision)?.name;
  const code = withCode ? ` (${hub.project.code})` : "";
  return `${hub.project.displayName}${code}${rev ? ` / ${rev}` : ""}`;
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
// 추가": the System table and the 선택한 System panel, then [정보 입력으로 →] opens the input step (no
// Registration yet), whose save creates it and opens S5. With missing predecessors the plan
// (steps, predecessors first) and the current step live in the URL, so a reload resumes
// (spec.md → 선행 System 순차 등록). [추천] shows the recommended Systems as cards above the table.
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
      <Link to={`/projects/${pid}`}>← {hub.data.project.displayName}</Link>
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
              ? `${josa(nameOf(plan[plan.length - 1].systemId), "을/를")} 추가하려고 선택하셨습니다. 먼저 함께 추가하기로 한 ${josa(stepName(plan[step]), "을/를")} 입력합니다(${step + 1}/${plan.length})`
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
        함께 추가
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
            {i < steps.length - 1 && " (선행)"}
          </li>
        ))}
      </ol>
    </div>
  );
}

const tag = (style: React.CSSProperties): React.CSSProperties => ({
  display: "inline-flex",
  alignItems: "center",
  height: 22,
  padding: "0 8px",
  borderRadius: 5,
  fontSize: 12,
  whiteSpace: "nowrap",
  background: "#fff",
  ...style,
});

/** A 추천 카드 (canvas F4): name, Scope, reasons, description · owners, predecessor states. */
function RecommendCard({
  candidate: c,
  picked,
  onPick,
}: {
  candidate: SystemCandidate;
  picked: boolean;
  onPick: () => void;
}) {
  const about = [c.description, c.ownerNames.join(", ")].filter(Boolean).join(" · ");
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={onPick}
      style={{
        all: "unset",
        boxSizing: "border-box",
        cursor: "pointer",
        display: "flex",
        flexDirection: "column",
        gap: 6,
        padding: "12px 14px",
        borderRadius: 8,
        background: picked ? "#f7faff" : "#fff",
        border: picked ? `2px solid ${C.primary}` : `1px solid ${C.line}`,
      }}
    >
      <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <b style={{ fontSize: 15 }}>{c.name}</b>
        <span style={tag({ background: C.chipBg, fontSize: 11, fontWeight: 600, height: 20 })}>
          {SCOPE_LABEL[c.scope]}
        </span>
        <span style={{ flexGrow: 1 }} />
        {c.recommend.map((r) => (
          <span
            key={r.kind}
            style={tag(
              r.kind === "ALARM_DUE"
                ? {
                    border: `1.5px solid ${(r.daysLeft ?? 0) < 0 ? C.required : STATE.need.fg}`,
                    color: (r.daysLeft ?? 0) < 0 ? C.required : STATE.need.fg,
                    fontWeight: 700,
                  }
                : { border: `1px dashed ${C.primaryDashed}`, color: C.primary },
            )}
          >
            {r.kind === "ALARM_DUE" ? alarmText(r) : reasonText(r)}
          </span>
        ))}
      </span>
      {about && <span style={{ color: C.muted }}>{about}</span>}
      <span style={{ fontSize: 12, display: "flex", gap: 6, flexWrap: "wrap" }}>
        {c.predecessors.length === 0 ? (
          <span style={{ color: C.muted }}>선행 없음</span>
        ) : (
          <>
            선행
            {c.predecessors.map((p, i) => (
              <span key={p.systemId} style={{ display: "inline-flex", gap: 4 }}>
                {p.name}
                {!p.available ? (
                  <span style={{ color: C.muted }}>추가할 수 없음</span>
                ) : p.revisions ? (
                  <span style={tag({ border: `1px solid ${C.line}` })}>
                    {`${p.revisions.filter((r) => r.registrationId != null).length}/${p.revisions.length} 추가`}
                  </span>
                ) : p.status ? (
                  <StatusBadge status={p.status} missingCount={p.missingCount ?? 0} />
                ) : (
                  <span style={tag({ border: `1px dashed ${C.primaryDashed}`, color: C.primary })}>
                    추가 전
                  </span>
                )}
                {i < c.predecessors.length - 1 && " · "}
              </span>
            ))}
          </>
        )}
      </span>
    </button>
  );
}

function Picker({
  hub,
  candidates,
  revision,
  onNext,
}: {
  hub: Hub;
  candidates: SystemCandidate[];
  revision: number | null;
  /** `order`: the steps to register, predecessors first, the picked one last. */
  onNext: (systemId: number, revision: number | null, order: Step[]) => void;
}) {
  const [q, setQ] = useState("");
  const [scope, setScope] = useState("ALL");
  const recommended = candidates.filter((c) => !c.registrationId && c.recommend.length > 0);
  const [tab, setTab] = useState(recommended.length ? "REC" : "ALL");
  const mine = tab === "MINE";
  const [picked, setPicked] = useState<number | null>(null);
  const [planRev, setPlanRev] = useState<number | null>(revision);
  const [addingRev, setAddingRev] = useState(false);
  const shown = candidates.filter(
    (c) =>
      c.name.toLowerCase().includes(q.trim().toLowerCase()) &&
      (scope === "ALL" || c.scope === scope) &&
      (!mine || c.mine),
  );
  const cards = recommended.filter((c) => shown.includes(c));
  const [cardsOpen, setCardsOpen] = useState(false); // folded by default, not remembered
  // The System Group filter narrows only the full table (screens.md → S4).
  const [group, setGroup] = useState("");
  const groups = groupMatches(
    [...new Set(candidates.flatMap((c) => (c.group ? [c.group] : [])))],
    "",
  );
  const rows = shown.filter((c) => inGroup(c.group, group));
  const pick = candidates.find((c) => c.systemId === picked);
  const needsRev = pick?.scope === "PR" && planRev == null;
  const planFor = pick
    ? { systemId: pick.systemId, revision: pick.scope === "PR" ? planRev : null }
    : null;
  const plan = useQuery({
    queryKey: ["registration-plan", hub.project.id, planFor],
    enabled: planFor != null && !needsRev,
    queryFn: () =>
      apiFetch<RegistrationPlan>("/registration-plans", {
        method: "POST",
        body: {
          systemId: planFor!.systemId,
          projectId: hub.project.id,
          revisionId: planFor!.revision,
        },
      }),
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
  // and the table above only knows the Revision in the URL.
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
      title: "비활성을 해제할까요?",
      content: `${c.name}: ${c.deactivatedBy ? `${c.deactivatedBy}님이 ` : ""}${
        c.deactivatedAt ? `${c.deactivatedAt.slice(0, 10)}에 ` : ""
      }비활성화했습니다. 해제하고 입력할까요?`,
      okText: "해제하고 입력",
      cancelText: "취소",
      onOk: () => reactivate.mutateAsync(c.registrationId!),
    });

  return (
    <>
      <div className="reg-card-head" style={{ gap: 12 }}>
        <Typography.Title level={1} style={TITLE}>
          System 추가
        </Typography.Title>
        <Typography.Text type="secondary">{where(hub, revision)}</Typography.Text>
        <span style={{ flexGrow: 1 }} />
        <Input
          aria-label="System 이름 검색"
          placeholder="System 이름 검색"
          style={{ width: 240 }}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <Typography.Text
        type="secondary"
        style={{ display: "block", fontSize: 12, margin: "6px 0 14px" }}
      >
        추가할 System을 고르세요. Revision별 System은 Revision도 고릅니다. [정보 입력으로]를 누르면
        입력 화면이 열리고, 저장해야 추가됩니다.
      </Typography.Text>
      <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
        <Space orientation="vertical" size={12} style={{ flexGrow: 1, minWidth: 0 }}>
          <Space>
            <Segmented
              value={tab}
              onChange={setTab}
              options={[
                { value: "REC", label: `추천 ${recommended.length}` },
                { value: "ALL", label: `전체 ${candidates.length}` },
                { value: "MINE", label: `내가 담당 ${candidates.filter((c) => c.mine).length}` },
              ]}
            />
            <Select
              aria-label="추가 단위"
              style={{ width: 150 }}
              value={scope}
              onChange={setScope}
              options={[
                { value: "ALL", label: "추가 단위 전체", title: "추가 단위 전체" },
                { value: "P", label: SCOPE_LABEL.P, title: SCOPE_LABEL.P },
                { value: "PR", label: SCOPE_LABEL.PR, title: SCOPE_LABEL.PR },
              ]}
            />
          </Space>
          {tab === "REC" && cards.length > 0 && (
            <button
              type="button"
              className="reg-fold"
              aria-expanded={cardsOpen}
              onClick={() => setCardsOpen((o) => !o)}
              style={{ fontSize: 13, color: C.text }}
            >
              <span aria-hidden style={{ fontSize: 10, color: C.muted }}>
                {cardsOpen ? <DownOutlined /> : <RightOutlined />}
              </span>
              <b>{`추천 System ${cards.length}`}</b>
            </button>
          )}
          {tab === "REC" && cards.length > 0 && cardsOpen && (
            <div
              role="region"
              aria-label="추천 System"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: 10,
              }}
            >
              {cards.map((c) => (
                <RecommendCard
                  key={c.systemId}
                  candidate={c}
                  picked={picked === c.systemId}
                  onPick={() => setPicked(c.systemId)}
                />
              ))}
            </div>
          )}
          <div className="reg-card-head">
            <Typography.Title level={2} className="reg-nowrap" style={{ margin: 0, fontSize: 14 }}>
              전체 System
            </Typography.Title>
            <Typography.Text type="secondary">
              {rows.length} · 이름순 · 이미 추가된 System은 흐리게
            </Typography.Text>
            <span style={{ flexGrow: 1 }} />
            <SystemGroupFilter groups={groups} value={group} onChange={setGroup} />
          </div>
          <Table
            rowKey="systemId"
            size="small"
            bordered={false}
            pagination={false}
            scroll={{ x: "max-content" }}
            dataSource={[...rows].sort((a, b) => a.name.localeCompare(b.name))}
            onRow={(c) => ({ style: c.registrationId ? { opacity: 0.5 } : undefined })}
            columns={[
              {
                key: "pick",
                width: 36,
                render: (_, c) =>
                  c.registrationId ? null : (
                    <Radio
                      aria-label={`${c.name} 선택`}
                      checked={picked === c.systemId}
                      onChange={() => setPicked(c.systemId)}
                    />
                  ),
              },
              { title: "System", key: "name", render: (_, c) => <b>{c.name}</b> },
              {
                title: "System Group",
                key: "group",
                render: (_, c) =>
                  c.group ?? <Typography.Text type="secondary">미분류</Typography.Text>,
              },
              {
                title: "설명",
                key: "description",
                // The one column that may wrap: a long description stays within this width.
                render: (_, c) => (
                  <Typography.Text
                    type="secondary"
                    style={{ display: "block", maxWidth: 220, whiteSpace: "normal" }}
                  >
                    {c.description ?? "─"}
                  </Typography.Text>
                ),
              },
              { title: "담당", key: "owners", render: (_, c) => c.ownerNames.join(", ") || "─" },
              {
                title: "선행",
                key: "predecessors",
                render: (_, c) =>
                  c.predecessors.map((p) => p.name).join(", ") || (
                    <Typography.Text type="secondary">없음</Typography.Text>
                  ),
              },
              {
                title: "추가 단위",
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
                  revision || candidates.every((c) => c.scope === "P") ? "이 Revision" : "상태",
                key: "status",
                render: (_, c) =>
                  c.registrationId ? (
                    <Space size={6}>
                      <Link to={`/registrations/${c.registrationId}`}>
                        <StatusBadge status={c.status!} />
                      </Link>
                      {c.status === "DEACTIVATED" && (
                        <Button
                          size="small"
                          aria-label={`${c.name} 해제`}
                          onClick={() => askReactivate(c)}
                        >
                          해제
                        </Button>
                      )}
                    </Space>
                  ) : (
                    <Typography.Text type="secondary">─</Typography.Text>
                  ),
              },
            ]}
          />
        </Space>
        <Card
          size="small"
          role="region"
          aria-label="선택한 System"
          style={{ width: 320, flexShrink: 0 }}
          styles={{ body: { padding: 18 } }}
        >
          <Space orientation="vertical" size={12} style={{ width: "100%" }}>
            <Typography.Title level={2} style={{ margin: 0, fontSize: 15 }}>
              선택한 System
            </Typography.Title>
            <div>
              {pick ? (
                <div>
                  <b>{pick.name}</b> → {where(hub, pick.scope === "PR" ? planRev : null, false)}
                </div>
              ) : (
                <Typography.Text type="secondary">왼쪽 표에서 System을 고르세요</Typography.Text>
              )}
            </div>
            {pick && (
              <Typography.Text type="secondary">
                {pick.scope === "PR"
                  ? "Revision마다 따로 추가합니다"
                  : "Project 전체에 한 번 추가합니다"}
              </Typography.Text>
            )}
            {pick?.scope === "PR" && (
              <div>
                <div className="reg-label">Revision</div>
                {hub.revisions.length === 0 ? (
                  <Typography.Text type="secondary" style={{ display: "block", marginTop: 4 }}>
                    이 Project에는 아직 Revision이 없습니다
                  </Typography.Text>
                ) : (
                  <Select
                    aria-label="Revision"
                    placeholder="Revision 선택"
                    style={{ width: "100%", marginTop: 4 }}
                    value={planRev ?? undefined}
                    onChange={(v: number) => setPlanRev(v)}
                    options={hub.revisions.map((r) => ({
                      value: r.id,
                      label: r.name,
                      title: r.name,
                    }))}
                  />
                )}
                <Button
                  type="link"
                  size="small"
                  style={{ padding: 0, display: "block" }}
                  onClick={() => setAddingRev(true)}
                >
                  + 새 Revision 추가
                </Button>
              </div>
            )}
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
            {addingRev && (
              <RevisionAddDialog
                projectId={hub.project.id}
                projectCode={hub.project.code}
                fromErp={hub.project.source === "ERP"}
                added={hub.revisions.map((r) => r.name)}
                onCancel={() => setAddingRev(false)}
                onDone={(created) => {
                  setAddingRev(false);
                  setPlanRev(created.id);
                  qc.invalidateQueries({ queryKey: ["hub", hub.project.id] });
                  qc.invalidateQueries({ queryKey: ["system-candidates"] });
                }}
              />
            )}
            {pick && !needsRev && (
              // The notice comes with the plan: keep its room so the panel does not jump.
              <div style={{ minHeight: plan.data ? undefined : 36 }}>
                {plan.data && (
                  <PredecessorNotice
                    predecessors={predecessors}
                    unavailable={plan.data.unavailable}
                    noRevision={plan.data.noRevision}
                  />
                )}
              </div>
            )}
            <Button
              type="primary"
              block
              disabled={!pick || needsRev || checking || existingOff || (!existing && !plan.data)}
              onClick={() => {
                if (!pick) return;
                if (existing) {
                  navigate(`/registrations/${existing.registrationId}`, {
                    state: { autoRegistered: true },
                  });
                  return;
                }
                if (!plan.data) return;
                if (plan.data.steps.length > 1) setAsking(true);
                else onNext(pick.systemId, pick.scope === "PR" ? planRev : null, plan.data.steps);
              }}
            >
              정보 입력으로 →
            </Button>
            {existingOff && existing && (
              <Space size={8}>
                <Typography.Text style={{ color: C.incText, fontSize: 12 }}>
                  이 Revision에서는 비활성입니다
                </Typography.Text>
                <Button size="small" onClick={() => askReactivate(existing)}>
                  해제
                </Button>
              </Space>
            )}
            {(!pick || needsRev) && (
              <Typography.Text style={{ color: C.incText, fontSize: 12 }}>
                {!pick
                  ? "System을 고르세요"
                  : hub.revisions.length === 0
                    ? "Revision을 먼저 추가하세요"
                    : "Revision을 고르세요"}
              </Typography.Text>
            )}
          </Space>
        </Card>
      </div>
    </>
  );
}

const UNAVAILABLE: Record<string, string> = {
  NOT_PUBLISHED: "발행된 버전이 없어 함께 추가할 수 없습니다",
  NOT_IN_USE: "사용 중지되어 함께 추가할 수 없습니다",
};

const UNAVAILABLE_SHORT: Record<string, string> = {
  NOT_PUBLISHED: "발행된 버전이 없음",
  NOT_IN_USE: "사용 중지",
};

/** Under the 선택한 System panel: the predecessors not added yet (the dialog on [정보 입력으로 →]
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
          {`선행 System ${josa(names.join("/"), "이/가")} 아직 추가되어 있지 않습니다. 정보 입력으로를 누르면 함께 추가할지 묻습니다`}
        </Typography.Text>
      )}
      {noRevision.map((n) => (
        <Typography.Text
          key={n.systemId}
          type="secondary"
          style={{ display: "block", marginTop: 6, fontSize: 12 }}
        >
          {`${josa(n.systemName, "은/는")} Revision별 System입니다. Revision이 생기면 Revision마다 추가해야 합니다`}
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
        message.warning(`옵션에 없는 기본값 ${r.warnings.length}건을 채우지 않았습니다`);
      if (r.invalidated.length)
        message.warning(`확인에 실패한 체크 ${r.invalidated.length}건을 해제하고 추가했습니다`);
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
        {onBack && <Button onClick={onBack}>← System 선택</Button>}
      </div>
      {why && <Typography.Text>{why}</Typography.Text>}
      <Typography.Text style={{ color: C.incText, fontSize: 12 }}>
        아직 저장 전입니다. 저장해야 추가됩니다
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
        saveLabel={predecessorStep ? "저장하고 다음" : "저장하고 추가"}
        saveUnchanged
        extraActions={
          predecessorStep && (
            <>
              <Button onClick={onExclude}>이 System 제외</Button>
              <Button loading={create.isPending} onClick={() => create.mutate(undefined)}>
                나중에 입력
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
