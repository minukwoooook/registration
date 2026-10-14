import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, Input, Result, Space, Spin, Typography } from "antd";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import { useMe } from "../../api/me";
import type { Hub, HubMatrixRow } from "../../api/types";
import { overviewUrl } from "../../app/overviewReturn";
import { C, linkButton } from "../../app/theme";
import { RecommendChip } from "../../components/RecommendChip";
import { StatusBadge } from "../../components/StatusBadge";
import { StepIndicator } from "../../components/StepIndicator";
import { HubSystemTable } from "./HubSystemTable";
import { recommendRows } from "./hubRows";
import { ProjectInfoCard } from "./ProjectInfoCard";
import { RevisionAddDialog } from "./RevisionAddDialog";
import { RevisionHeaders } from "./RevisionHeaders";

// An unregistered cell of a registered table: grey, recommended or not (spec.md → Project 허브).
const addCell = {
  display: "inline-flex",
  alignItems: "center",
  height: 24,
  padding: "0 8px",
  borderRadius: 5,
  fontSize: 12,
  border: `1px dashed ${C.control}`,
  background: "#fff",
  color: C.faint,
};

const count = (text: string | number) => (
  <Typography.Text type="secondary" style={{ fontWeight: 400 }}>
    {text}
  </Typography.Text>
);

// S3 Project 허브, 상세 모드 (/projects/:pid): the registered Project 공통 and Revision별 Systems
// in tables of the same shape (System Group → System → status), then the recommendations in a
// card of their own (spec.md → Project 허브).
export function ProjectHubPage() {
  const pid = Number(useParams().pid);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const lookups = useLookups();
  const me = useMe();
  const [q, setQ] = useState("");
  const [addingRevision, setAddingRevision] = useState(false);
  const key = ["hub", pid];
  const hub = useQuery({
    queryKey: key,
    queryFn: () => apiFetch<Hub>(`/projects/${pid}/hub`),
    meta: { silent: true },
  });
  const reload = () => qc.invalidateQueries({ queryKey: key });

  if (hub.isError) return <Result status="404" title={hub.error.message} />;
  if (!hub.data || !lookups.data) return <Spin />;
  const { project, revisions, commonSystems, revisionMatrix } = hub.data;
  const addPath = `/projects/${project.id}/systems/new`;
  const registeredCommon = commonSystems.filter((s) => s.registrationId != null);
  const systemCount = registeredCommon.length + revisionMatrix.length;
  const found = (r: HubMatrixRow) => r.name.toLowerCase().includes(q.trim().toLowerCase());
  const registered = revisionMatrix
    .flatMap((r) => Object.values(r.cells))
    .filter((c) => c.registrationId != null).length;
  const recommended = recommendRows(hub.data);

  return (
    <Space orientation="vertical" size={14} style={{ width: "100%" }}>
      <Link to={overviewUrl()}>← Project System 현황</Link>
      <StepIndicator
        project
        revision={revisions.length > 0}
        system={systemCount > 0}
        revisionCount={revisions.length}
        systemCount={systemCount}
      />
      <ProjectInfoCard
        card={project}
        lookups={lookups.data}
        canManageTeams={me.data?.isAdmin === true}
        onChanged={reload}
        onDeleted={() => navigate("/overview")}
      />
      {/* In registration order: Revision별 Systems need a Revision first (screens.md → S3). */}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        <Button
          type="primary"
          style={{ height: 26, padding: "0 10px", borderRadius: 6, fontSize: 12 }}
          onClick={() => setAddingRevision(true)}
        >
          + Revision 추가
        </Button>
        {/* One way in: S4 lists every System, Project 공통 and Revision별 alike. */}
        <Link to={addPath} style={linkButton(true)}>
          + System 추가
        </Link>
      </div>
      {addingRevision && (
        <RevisionAddDialog
          projectId={project.id}
          projectCode={project.code}
          fromErp={project.source === "ERP"}
          onDone={() => {
            setAddingRevision(false);
            reload();
          }}
          onCancel={() => setAddingRevision(false)}
        />
      )}
      <Card size="small" title="Project 공통 System">
        <HubSystemTable
          rows={registeredCommon}
          columns={[{ key: "status", title: "상태" }]}
          empty="등록된 공통 System이 없습니다"
          renderCell={(s) => (
            <Link to={`/registrations/${s.registrationId}`}>
              <StatusBadge status={s.status!} missingCount={s.missingCount ?? 0} />
            </Link>
          )}
        />
      </Card>
      <Card
        size="small"
        title={
          <Space>
            Revision별 System
            {count(`등록 ${registered}`)}
          </Space>
        }
        extra={
          <Input
            aria-label="System 찾기"
            placeholder="System 찾기"
            style={{ width: 180 }}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        }
      >
        <RevisionHeaders
          revisions={revisions}
          onChanged={reload}
          rows={revisionMatrix.filter(found)}
          renderCell={(row, r) => {
            const cell = row.cells[String(r.id)];
            if (cell?.registrationId != null) {
              return (
                <Link to={`/registrations/${cell.registrationId}`}>
                  <StatusBadge status={cell.status!} missingCount={cell.missingCount ?? 0} />
                </Link>
              );
            }
            return (
              <Link
                aria-label={`${row.name} ${r.name} + 추가`}
                to={`${addPath}?revision=${r.id}&system=${row.systemId}`}
                style={addCell}
              >
                + 추가
              </Link>
            );
          }}
        />
      </Card>
      {recommended.length > 0 && (
        <Card
          size="small"
          title={
            <Space>
              추천 System · 아직 등록되지 않음
              {count(recommended.length)}
            </Space>
          }
        >
          <HubSystemTable
            rows={recommended}
            columns={[
              { key: "targets", title: "대상" },
              { key: "reasons", title: "추천 사유" },
            ]}
            empty={null}
            renderCell={(row, col) =>
              col === "targets" ? (
                <Space wrap size={6}>
                  {row.targets.map((t) => (
                    <RecommendChip
                      key={t.revisionId ?? 0}
                      name={t.label}
                      label={`${row.name} ${t.label} 등록`}
                      tip={t.reasons.join("\n")}
                      reasons={t.recommend ?? []}
                      daysLeft={t.daysLeft}
                      to={`${addPath}?${t.revisionId != null ? `revision=${t.revisionId}&` : ""}system=${row.systemId}`}
                    />
                  ))}
                </Space>
              ) : (
                // one reason per line (spec.md → Project 허브)
                <div>
                  {row.reasons.map((x) => (
                    <div key={x}>{x}</div>
                  ))}
                </div>
              )
            }
          />
        </Card>
      )}
    </Space>
  );
}
