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
        message.warning(`Skipped ${r.warnings.length} default values that aren't in the options`);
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
        title: "This System can't be deleted",
        content: "Only an ADMIN can delete a System with values you entered or copied.",
        okText: "OK",
      });
      return;
    }
    const successors = plan.successors.map(
      (s) =>
        `${s.systemName} (${s.projectDisplayName}${s.revisionName ? ` / ${s.revisionName}` : ""})`,
    );
    Modal.confirm({
      title: `Delete ${reg.system.name} from this Project${reg.revision ? ` (${reg.revision.name})` : ""}?`,
      content: (
        <Space orientation="vertical" size={6}>
          <span>This deletes values, Items and history. It can't be undone.</span>
          {successors.length > 0 && (
            <Typography.Text style={{ color: C.incText }}>
              {`${successors.length} ${successors.length === 1 ? "successor that links" : "successors that link"} to ${reg.system.name} will lose the link: ${successors.join(", ")}`}
            </Typography.Text>
          )}
        </Space>
      ),
      okText: "Delete",
      okButtonProps: { danger: true },
      cancelText: "Cancel",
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
          <Tooltip title={dirty ? "Save your changes first" : undefined}>
            <Button
              disabled={dirty || view !== "form" || deactivated}
              onClick={() => setCopying(true)}
            >
              Copy from another Project
            </Button>
          </Tooltip>
          <Tooltip title={dirty ? "Save your changes first" : undefined}>
            <Button
              disabled={dirty}
              onClick={() => navigate(`/systems/${reg.system.id}?tab=compare&regs=${reg.id}`)}
            >
              Compare with other Projects
            </Button>
          </Tooltip>
          {view === "form" ? (
            <Button disabled={dirty} onClick={() => setView("history")}>
              History
            </Button>
          ) : (
            <Button onClick={() => setView("form")}>Back to form</Button>
          )}
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                {
                  key: "active",
                  label: deactivated ? "Reactivate" : "Deactivate",
                  onClick: () =>
                    deactivated
                      ? setActive.mutate(true)
                      : Modal.confirm({
                          title: "Deactivate this System?",
                          content:
                            "Deactivating removes it from this Project's support. You can reactivate it any time.",
                          okText: "Deactivate",
                          cancelText: "Cancel",
                          onOk: () => setActive.mutateAsync(false),
                        }),
                },
                { key: "delete", danger: true, label: "Delete", onClick: () => void askDelete() },
              ],
            }}
          >
            <Button aria-label="More actions">⋯</Button>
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
                          title={`If this Revision doesn't need ${p.name}, add it and then deactivate it`}
                        >
                          {`${p.name} isn't added to ${r.revisionName} (required by ${reg.system.name})`}
                        </span>
                      }
                      action={
                        !embedded && (
                          <Link
                            to={`/projects/${reg.project.id}/systems/new?revision=${r.revisionId}&system=${p.systemId}`}
                          >
                            Add it →
                          </Link>
                        )
                      }
                    />
                  ))
              : [],
          )}
        {autoRegistered && reg.origin === "DEFAULT_SYS" && (
          <Alert
            type="info"
            showIcon
            title="This System was added automatically as a Default System"
          />
        )}
        {deactivated && (
          <Alert
            type="warning"
            showIcon
            title="This System is deactivated"
            description={
              reg.deactivatedBy || reg.deactivatedAt
                ? `Deactivated${reg.deactivatedBy ? ` by ${reg.deactivatedBy}` : ""}${
                    reg.deactivatedAt ? ` on ${reg.deactivatedAt.slice(0, 10)}` : ""
                  }`
                : undefined
            }
            action={
              <Button
                size="small"
                loading={setActive.isPending}
                onClick={() => setActive.mutate(true)}
              >
                Reactivate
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
            message={`Saved, but these checks failed verification and were unticked: ${cleared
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
          ? "✓ Saved · Registered"
          : left
            ? `Saved · ${saved.missingCount} required ${saved.missingCount === 1 ? "field" : "fields"} left`
            : "Saved"
      }
      action={
        <Space>
          {left && firstMissing && (
            <Button size="small" onClick={() => onJump(firstMissing)}>
              Go to first empty field
            </Button>
          )}
          {onBack && (
            <Button size="small" onClick={onBack}>
              Back to Project page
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
      <span className="reg-label">Support period</span>
      <Input
        aria-label="Support start"
        type="date"
        style={{ width: 150 }}
        value={start}
        onChange={(e) => setStart(e.target.value)}
      />
      ~
      <Input
        aria-label="Support end"
        type="date"
        style={{ width: 150 }}
        value={end}
        onChange={(e) => setEnd(e.target.value)}
      />
      <Typography.Text type="secondary">
        {reg.supportEndDefault
          ? `Defaults to PRA Date ${reg.supportEndDefault}`
          : "No default end (PRA not set)"}
      </Typography.Text>
      {changed && (
        <Button size="small" loading={save.isPending} onClick={() => save.mutate()}>
          Save period
        </Button>
      )}
    </div>
  );
}
