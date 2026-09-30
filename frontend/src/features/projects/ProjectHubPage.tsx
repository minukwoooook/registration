import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, Input, Result, Space, Spin, Typography } from "antd";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { Hub } from "../../api/types";
import { C, linkButton } from "../../app/theme";
import { StatusBadge } from "../../components/StatusBadge";
import { StepIndicator } from "../../components/StepIndicator";
import { ProjectInfoCard } from "./ProjectInfoCard";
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
// Revision matrix (canvas "S3 Project 허브"). Recommendations (P7) join the two areas later.
export function ProjectHubPage() {
  const pid = Number(useParams().pid);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const lookups = useLookups();
  const [q, setQ] = useState("");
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
  const systemCount = commonSystems.length + revisionMatrix.length;
  const rows = revisionMatrix.filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase()));
  const registered = revisionMatrix.reduce((n, r) => n + Object.keys(r.cells).length, 0);

  return (
    <Space orientation="vertical" size={14} style={{ width: "100%" }}>
      <Link to="/overview">← 등록 현황</Link>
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
        onChanged={reload}
        onDeleted={() => navigate("/overview")}
      />
      <Card
        size="small"
        title="Project 공통 System"
        extra={
          <Link to={addPath} style={linkButton()}>
            + System 추가
          </Link>
        }
      >
        {commonSystems.length ? (
          <Space wrap size={8}>
            {commonSystems.map((s) => (
              <Link key={s.registrationId} to={`/registrations/${s.registrationId}`}>
                <StatusBadge status={s.status} missingCount={s.missingCount} name={s.name} chip />
              </Link>
            ))}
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
              등록 {registered}
            </Typography.Text>
          </Space>
        }
        extra={
          <Space>
            <Input
              aria-label="System 찾기"
              placeholder="System 찾기"
              style={{ width: 180 }}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <Link to={addPath} style={linkButton(true)}>
              + System 추가
            </Link>
          </Space>
        }
      >
        <RevisionHeaders
          projectId={project.id}
          projectCode={project.code}
          source={project.source}
          revisions={revisions}
          onChanged={reload}
          rows={rows}
          renderCell={(row, r) => {
            const cell = row.cells[String(r.id)];
            return cell ? (
              <Link to={`/registrations/${cell.registrationId}`}>
                <StatusBadge status={cell.status} missingCount={cell.missingCount} />
              </Link>
            ) : (
              <Link
                aria-label={`${row.name} ${r.name} + 추가`}
                to={`${addPath}?revision=${r.id}&system=${row.systemId}`}
                style={dashed}
              >
                + 추가
              </Link>
            );
          }}
        />
      </Card>
    </Space>
  );
}
