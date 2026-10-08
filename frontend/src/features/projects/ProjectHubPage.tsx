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
import { ProjectInfoCard } from "./ProjectInfoCard";
import { RevisionAddDialog } from "./RevisionAddDialog";
import { RevisionHeaders } from "./RevisionHeaders";

const dashed = {
  display: "inline-flex",
  alignItems: "center",
  gap: 5,
  height: 24,
  padding: "0 8px",
  borderRadius: 5,
  fontSize: 12,
  border: `1px dashed ${C.primaryDashed}`,
  background: "#fff",
  color: C.primary,
};

// S3 Project 허브, 상세 모드 (/projects/:pid): Project 공통 System chips and the System ×
// Revision matrix (canvas "S3 Project 허브"), each with the recommended Systems as dashed chips;
// recommended Systems registered in no Revision come last under their own heading.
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
  const { project, revisions, commonSystems, revisionMatrix, recommendedOnly } = hub.data;
  const addPath = `/projects/${project.id}/systems/new`;
  const registeredCommon = commonSystems.filter((s) => s.registrationId != null);
  const systemCount = registeredCommon.length + revisionMatrix.length;
  const found = (r: HubMatrixRow) => r.name.toLowerCase().includes(q.trim().toLowerCase());
  const cells = [...revisionMatrix, ...recommendedOnly].flatMap((r) => Object.values(r.cells));
  const registered = cells.filter((c) => c.registrationId != null).length;
  const recommended = cells.length - registered;

  return (
    <Space orientation="vertical" size={14} style={{ width: "100%" }}>
      <Link to={overviewUrl()}>← 등록 현황</Link>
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
        {commonSystems.length ? (
          <Space wrap size={8}>
            {commonSystems.map((s) =>
              s.registrationId != null ? (
                <Link key={s.systemId} to={`/registrations/${s.registrationId}`}>
                  <StatusBadge
                    status={s.status!}
                    missingCount={s.missingCount ?? 0}
                    name={s.name}
                    chip
                  />
                </Link>
              ) : (
                <RecommendChip
                  key={s.systemId}
                  name={s.name}
                  reasons={s.recommend ?? []}
                  daysLeft={s.daysLeft}
                  to={`${addPath}?system=${s.systemId}`}
                />
              ),
            )}
          </Space>
        ) : (
          <Typography.Text type="secondary">등록된 공통 System이 없습니다</Typography.Text>
        )}
      </Card>
      <Card
        size="small"
        title={
          <Space>
            Revision별 System
            <Typography.Text type="secondary" style={{ fontWeight: 400 }}>
              {recommended ? `등록 ${registered} · 추천 ${recommended}` : `등록 ${registered}`}
            </Typography.Text>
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
          recommendedRows={recommendedOnly.filter(found)}
          renderCell={(row, r) => {
            const cell = row.cells[String(r.id)];
            const to = `${addPath}?revision=${r.id}&system=${row.systemId}`;
            if (cell?.registrationId != null) {
              return (
                <Link to={`/registrations/${cell.registrationId}`}>
                  <StatusBadge status={cell.status!} missingCount={cell.missingCount ?? 0} />
                </Link>
              );
            }
            return cell ? (
              <RecommendChip reasons={cell.recommend ?? []} daysLeft={cell.daysLeft} to={to} />
            ) : (
              <Link aria-label={`${row.name} ${r.name} + 추가`} to={to} style={dashed}>
                + 추가
              </Link>
            );
          }}
        />
      </Card>
    </Space>
  );
}
