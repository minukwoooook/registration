import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  ConfigProvider,
  Dropdown,
  Input,
  Modal,
  Result,
  Space,
  Spin,
  Tag,
  Tooltip,
  Typography,
  message,
} from "antd";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { ApiError, apiFetch, type ErrorField } from "../../api/client";
import { ProjectHubLink } from "../../components/ProjectHubLink";
import { useLookups } from "../../api/lookups";
import type {
  CopyPreview,
  Form as FormData,
  Invalidated,
  RegDeleteDryRun,
  RegistrationHeader,
  SaveResult,
  ValuesPatch,
} from "../../api/types";
import { getEmbedEntry, isEmbedded } from "../../app/session";
import { C, TITLE } from "../../app/theme";
import { useLeaveGuard } from "../../app/useLeaveGuard";
import { josa } from "../../components/josa";
import { PredecessorBadges } from "../../components/PredecessorBadges";
import { waitingValues } from "../../components/waitingValues";
import { StatusBadge } from "../../components/StatusBadge";
import { CopyDialog } from "./CopyDialog";
import { InputForm } from "./InputForm";
import { RegistrationHistory } from "./RegistrationHistory";
import { apiRuntime } from "./runtime";

// S5 정보 입력 (/registrations/:regId?focus=&item=). Values, Items, support period, 값 불러오기,
// 변경 이력, 비활성화/해제, 삭제. A blocked Link opens another S5, so each Registration gets a
// fresh page.
export function RegistrationPage() {
  const regId = Number(useParams().regId);
  return <RegistrationScreen key={regId} regId={regId} />;
}

// What a save left behind (screens.md → S5 저장 결과 배너). S4 hands it over when its last step
// creates the Registration.
type Saved = { status: string; missingCount: number };

function RegistrationScreen({ regId }: { regId: number }) {
  const [params] = useSearchParams();
  const here = useLocation();
  const handOver = here.state as { saved?: Saved; autoRegistered?: boolean } | null;
  const arrived = handOver?.saved;
  const [saved, setSaved] = useState<Saved | undefined>(arrived);
  const [autoRegistered] = useState(handOver?.autoRegistered === true);
  // `?focus=` highlights a cell when the page opens; a save ends it.
  const [focus, setFocus] = useState(() => {
    const inputKey = params.get("focus");
    return inputKey ? { inputKey, item: params.get("item") } : undefined;
  });
  // [첫 빈 칸으로 이동] re-mounts the form on the focused cell; it is only offered while clean.
  const [jumps, setJumps] = useState(0);
  const qc = useQueryClient();
  const navigate = useNavigate();
  // A System page popup: nothing leads to S3 or S4 (screens.md → S5-E).
  const embedded = isEmbedded();
  const lookups = useLookups();
  const key = ["registration", regId];
  const form = useQuery({
    queryKey: key,
    queryFn: () => apiFetch<FormData>(`/registrations/${regId}/form`),
    meta: { silent: true },
  });
  const [errors, setErrors] = useState<ErrorField[]>([]);
  const [cleared, setCleared] = useState<Invalidated[]>([]);
  const [dirty, setDirty] = useState(false);
  const onDirtyChange = useCallback((d: boolean) => {
    setDirty(d);
    if (d) setSaved(undefined);
  }, []);
  // The hand-over is shown once: a reload must not bring the banner back.
  useEffect(() => {
    if (handOver) navigate(here.pathname + here.search, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on arrival
  const [view, setView] = useState<"form" | "history">("form");
  const [copying, setCopying] = useState(false);
  const [copy, setCopy] = useState<{ preview: CopyPreview; n: number }>();
  useLeaveGuard(dirty);
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  const reg = form.data?.registration;
  const runtime = useMemo(
    () =>
      reg && form.data
        ? apiRuntime({
            systemId: reg.system.id,
            versionId: reg.versionId,
            projectId: reg.project.id,
            revisionId: reg.revision?.id ?? null,
          })
        : undefined,
    [reg, form.data],
  );
  const labels = useMemo(
    () =>
      new Map(
        (form.data?.sections ?? []).flatMap((s) => s.inputs.map((i) => [i.inputKey, i.label])),
      ),
    [form.data],
  );

  const save = useMutation({
    meta: { silent: true },
    mutationFn: (patch: ValuesPatch) =>
      apiFetch<SaveResult>(`/registrations/${regId}/values`, { method: "PATCH", body: patch }),
    onSuccess: (r) => {
      setErrors([]);
      setCleared(r.invalidated);
      setCopy(undefined);
      setFocus(undefined);
      setSaved({ status: r.status, missingCount: r.missingCount });
      if (r.warnings.length) {
        message.warning(`옵션에 없는 기본값 ${r.warnings.length}건을 채우지 않았습니다`);
      }
      refresh();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.fields.length) setErrors(e.fields);
      else message.error(e.message);
    },
  });

  const setActive = useMutation({
    mutationFn: (on: boolean) =>
      apiFetch(`/registrations/${regId}/${on ? "reactivate" : "deactivate"}`, { method: "POST" }),
    onSuccess: refresh,
  });

  const askDelete = async () => {
    if (!reg) return;
    const plan = await apiFetch<RegDeleteDryRun>(`/registrations/${regId}?dryRun=true`, {
      method: "DELETE",
    });
    if (!plan.deletable) {
      Modal.warning({
        title: "삭제할 수 없습니다",
        content: "직접 입력하거나 불러온 값이 있는 System은 ADMIN만 지울 수 있습니다.",
        okText: "확인",
      });
      return;
    }
    const successors = plan.successors.map(
      (s) =>
        `${s.systemName} (${s.projectDisplayName}${s.revisionName ? ` / ${s.revisionName}` : ""})`,
    );
    Modal.confirm({
      title: `이 Project${reg.revision ? `의 ${reg.revision.name}` : ""}에서 ${josa(reg.system.name, "을/를")} 삭제할까요?`,
      content: (
        <Space orientation="vertical" size={6}>
          <span>값, Item, 변경 이력이 함께 지워지고 되돌릴 수 없습니다.</span>
          {successors.length > 0 && (
            <Typography.Text style={{ color: C.incText }}>
              {`${reg.system.name}의 값을 Link로 받는 후행 ${successors.length}건은 연결이 끊깁니다: ${successors.join(", ")}`}
            </Typography.Text>
          )}
        </Space>
      ),
      okText: "삭제",
      okButtonProps: { danger: true },
      cancelText: "취소",
      onOk: async () => {
        await apiFetch(`/registrations/${regId}`, { method: "DELETE" });
        setDirty(false);
        qc.removeQueries({ queryKey: key });
        navigate(getEmbedEntry() ?? `/projects/${form.data!.registration!.project.id}`);
      },
    });
  };

  if (form.isError) return <Result status="404" title={form.error.message} />;
  if (!form.data || !lookups.data || !reg) return <Spin />;
  const deactivated = reg.status === "DEACTIVATED";
  const projectLine = `${reg.project.displayName} (${reg.project.code})${reg.revision ? ` / ${reg.revision.name}` : ""}`;

  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      {/* A fixed parent, not where the PM came from (screens.md → 공통). */}
      {!embedded && <ProjectHubLink projectId={reg.project.id} name={reg.project.displayName} />}
      {/* Three lines on the left, the actions on the right (screens.md → S5, P9zm). */}
      <div data-testid="reg-header" className="reg-page-head">
        <div className="reg-page-identity">
          <div className="reg-page-title">
            <Typography.Title level={1} style={TITLE}>
              {reg.system.name}
            </Typography.Title>
            <StatusBadge status={reg.status} missingCount={reg.missingCount} />
            <Tag variant="filled">v{reg.versionNo}</Tag>
          </div>
          <div>
            {embedded ? (
              <Typography.Text style={{ color: C.muted }}>{projectLine}</Typography.Text>
            ) : (
              <Link to={`/projects/${reg.project.id}`} style={{ color: C.muted }}>
                {projectLine}
              </Link>
            )}
          </div>
          {(form.data.predecessors ?? []).length > 0 && (
            <div>
              <PredecessorBadges
                predecessors={form.data.predecessors ?? []}
                projectId={reg.project.id}
                revisionId={reg.revision?.id ?? null}
                waiting={waitingValues(form.data.sections, form.data.linkIssues ?? [])}
                addable={!embedded}
              />
            </div>
          )}
        </div>
        <div className="reg-page-actions">
          <Tooltip title={dirty ? "저장하지 않은 변경을 먼저 저장하세요" : undefined}>
            <Button
              disabled={dirty || view !== "form" || deactivated}
              onClick={() => setCopying(true)}
            >
              다른 Project에서 불러오기
            </Button>
          </Tooltip>
          <Tooltip title={dirty ? "저장하지 않은 변경을 먼저 저장하세요" : undefined}>
            <Button
              disabled={dirty}
              onClick={() => navigate(`/systems/${reg.system.id}?tab=compare&regs=${reg.id}`)}
            >
              다른 Project와 비교
            </Button>
          </Tooltip>
          {view === "form" ? (
            <Button disabled={dirty} onClick={() => setView("history")}>
              변경 이력
            </Button>
          ) : (
            <Button onClick={() => setView("form")}>입력으로 돌아가기</Button>
          )}
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                {
                  key: "active",
                  label: deactivated ? "비활성 해제" : "비활성화",
                  onClick: () =>
                    deactivated
                      ? setActive.mutate(true)
                      : Modal.confirm({
                          title: "비활성화할까요?",
                          content:
                            "비활성화하면 이 Project의 지원 대상에서 빠집니다. 언제든 해제할 수 있습니다.",
                          okText: "비활성화",
                          cancelText: "취소",
                          onOk: () => setActive.mutateAsync(false),
                        }),
                },
                { key: "delete", danger: true, label: "삭제", onClick: () => void askDelete() },
              ],
            }}
          >
            <Button aria-label="더보기">⋯</Button>
          </Dropdown>
        </div>
      </div>
      {/* Notices, support period and banners line up with the form sheet (style.md → 입력 폼 시트). */}
      <div className="reg-task">
        {reg.status !== "DONE" &&
          !deactivated &&
          (form.data.predecessors ?? []).flatMap((p) =>
            p.available && p.revisions
              ? p.revisions
                  .filter((r) => r.registrationId == null)
                  .map((r) => (
                    // A PR predecessor of this P System missing in a Revision (spec.md → PR 선행 →
                    // P 후행).
                    <Alert
                      key={`${p.systemId}:${r.revisionId}`}
                      type="warning"
                      showIcon
                      title={
                        <span
                          title={`이 Revision에 ${josa(p.name, "이/가")} 필요 없으면 추가한 뒤 비활성화하세요`}
                        >
                          {`${r.revisionName}에 ${josa(p.name, "이/가")} 추가되지 않았습니다(${reg.system.name}의 선행 시스템)`}
                        </span>
                      }
                      action={
                        !embedded && (
                          <Link
                            to={`/projects/${reg.project.id}/systems/new?revision=${r.revisionId}&system=${p.systemId}`}
                          >
                            추가하러 가기 →
                          </Link>
                        )
                      }
                    />
                  ))
              : [],
          )}
        {autoRegistered && reg.origin === "DEFAULT_SYS" && (
          <Alert type="info" showIcon title="이 System은 기본 System으로 자동 추가되었습니다" />
        )}
        {deactivated && (
          <Alert
            type="warning"
            showIcon
            title="비활성 상태입니다"
            description={
              reg.deactivatedBy || reg.deactivatedAt
                ? `${reg.deactivatedBy ? `${reg.deactivatedBy}님이 ` : ""}${
                    reg.deactivatedAt ? `${reg.deactivatedAt.slice(0, 10)}에 ` : ""
                  }비활성화했습니다`
                : undefined
            }
            action={
              <Button
                size="small"
                loading={setActive.isPending}
                onClick={() => setActive.mutate(true)}
              >
                비활성 해제
              </Button>
            }
          />
        )}
        <ConfigProvider componentDisabled={deactivated}>
          <SupportPeriod
            key={`${reg.supportStart}-${reg.supportEnd}`}
            reg={reg}
            onSaved={refresh}
          />
        </ConfigProvider>
        {cleared.length > 0 && (
          <Alert
            type="warning"
            showIcon
            closable
            onClose={() => setCleared([])}
            message={`저장했지만 확인에 실패해 체크를 해제했습니다: ${cleared
              .map(
                (c) =>
                  `${labels.get(c.inputKey) ?? c.inputKey}${c.item ? ` · ${c.item}` : ""} (${c.message})`,
              )
              .join(", ")}`}
          />
        )}
        {view === "form" && saved && !dirty && (
          <SavedBanner
            saved={saved}
            firstMissing={form.data.missing.find((m) => m.inputKey != null)}
            onJump={(m) => {
              setFocus({ inputKey: m.inputKey!, item: m.item ?? null });
              setJumps((n) => n + 1);
            }}
            onBack={embedded ? undefined : () => navigate(`/projects/${reg.project.id}`)}
          />
        )}
        {view === "form" && (
          <ConfigProvider componentDisabled={deactivated}>
            <InputForm
              key={`${form.dataUpdatedAt}-${copy?.n ?? 0}-${jumps}`}
              form={form.data}
              subcatTypes={lookups.data.subcatTypes}
              saving={save.isPending}
              errors={errors}
              runtime={runtime}
              copy={copy?.preview}
              linkExits={{
                projectId: reg.project.id,
                revisionId: reg.revision?.id ?? null,
                toAdd: !embedded,
              }}
              focus={focus}
              onDirtyChange={onDirtyChange}
              onSave={(patch) => save.mutate(patch)}
            />
          </ConfigProvider>
        )}
      </div>
      {view === "history" && <RegistrationHistory regId={regId} />}
      {copying && (
        <CopyDialog
          regId={regId}
          labels={labels}
          onCancel={() => setCopying(false)}
          onApply={(preview) => {
            setCopying(false);
            setCopy((c) => ({ preview, n: (c?.n ?? 0) + 1 }));
          }}
        />
      )}
    </Space>
  );
}

// The result of a save, for this Registration only. It never points at another System: whether
// that is the PM's next job is not for the screen to say (screens.md → 공통).
function SavedBanner({
  saved,
  firstMissing,
  onJump,
  onBack,
}: {
  saved: Saved;
  firstMissing?: FormData["missing"][number];
  onJump: (m: FormData["missing"][number]) => void;
  /** [Project로 돌아가기]; none in a System page popup (S5-E). */
  onBack?: () => void;
}) {
  const complete = saved.status === "IN_PROGRESS";
  const left = saved.status === "INCOMPLETE";
  return (
    <Alert
      type={complete ? "success" : "info"}
      title={
        complete
          ? "✓ 저장했습니다 · 등록 완료 상태입니다"
          : left
            ? `저장했습니다 · 필수 항목 ${saved.missingCount}개가 남았습니다`
            : "저장했습니다"
      }
      action={
        <Space>
          {left && firstMissing && (
            <Button size="small" onClick={() => onJump(firstMissing)}>
              첫 빈 칸으로 이동
            </Button>
          )}
          {onBack && (
            <Button size="small" onClick={onBack}>
              Project로 돌아가기
            </Button>
          )}
        </Space>
      }
    />
  );
}

function SupportPeriod({ reg, onSaved }: { reg: RegistrationHeader; onSaved: () => void }) {
  const [start, setStart] = useState(reg.supportStart ?? "");
  const [end, setEnd] = useState(reg.supportEnd ?? "");
  const save = useMutation({
    mutationFn: () =>
      apiFetch(`/registrations/${reg.id}`, {
        method: "PATCH",
        body: { supportStart: start || null, supportEnd: end || null },
      }),
    onSuccess: onSaved,
  });
  const changed = (start || null) !== reg.supportStart || (end || null) !== reg.supportEnd;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <span className="reg-label">지원 기간</span>
      <Input
        aria-label="지원 시작일"
        type="date"
        style={{ width: 150 }}
        value={start}
        onChange={(e) => setStart(e.target.value)}
      />
      ~
      <Input
        aria-label="지원 종료일"
        type="date"
        style={{ width: 150 }}
        value={end}
        onChange={(e) => setEnd(e.target.value)}
      />
      <Typography.Text type="secondary">
        {reg.supportEndDefault
          ? `비우면 PRA Date ${reg.supportEndDefault}`
          : "비우면 종료일 없음 (PRA 미정)"}
      </Typography.Text>
      {changed && (
        <Button size="small" loading={save.isPending} onClick={() => save.mutate()}>
          기간 저장
        </Button>
      )}
    </div>
  );
}
