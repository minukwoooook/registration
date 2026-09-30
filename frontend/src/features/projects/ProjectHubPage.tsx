import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, Empty, Result, Space, Spin, Table, Tag } from "antd";
import { Link, useNavigate, useParams } from "react-router";
import { apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { Hub } from "../../api/types";
import { StatusBadge } from "../../components/StatusBadge";
import { StepIndicator } from "../../components/StepIndicator";
import { ProjectInfoCard } from "./ProjectInfoCard";
import { RevisionHeaders } from "./RevisionHeaders";

// S3 Project 허브, 상세 모드 (/projects/:pid): Project 공통 System chips and the System ×
// Revision matrix. Recommendations (P7) join the two System areas later.
export function ProjectHubPage() {
  const pid = Number(useParams().pid);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const lookups = useLookups();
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

  return (
    <Space orientation="vertical" size="middle" style={{ width: "100%" }}>
      <Space size="large">
        <Link to="/overview">← 등록 현황</Link>
        <StepIndicator
          project
          revision={revisions.length > 0}
          system={commonSystems.length + revisionMatrix.length > 0}
        />
      </Space>
      <ProjectInfoCard
        card={project}
        lookups={lookups.data}
        onChanged={reload}
        onDeleted={() => navigate("/overview")}
      />
      <Card
        size="small"
        title="Project 공통 System"
        extra={<Link to={addPath}>+ System 추가</Link>}
      >
        {commonSystems.length ? (
          <Space wrap>
            {commonSystems.map((s) => (
              <Link key={s.registrationId} to={`/registrations/${s.registrationId}`}>
                <Tag>
                  {s.name} <StatusBadge status={s.status} missingCount={s.missingCount} />
                </Tag>
              </Link>
            ))}
          </Space>
        ) : (
          <Empty description="등록된 공통 System이 없습니다" />
        )}
      </Card>
      <Card size="small" title="Revision별 System">
        <RevisionHeaders
          projectId={project.id}
          projectCode={project.code}
          source={project.source}
          revisions={revisions}
          onChanged={reload}
        />
        {revisionMatrix.length > 0 && (
          <Table
            rowKey="systemId"
            size="small"
            pagination={false}
            dataSource={revisionMatrix}
            columns={[
              { title: "System", dataIndex: "name" },
              ...revisions.map((r) => ({
                key: r.id,
                title: r.name,
                render: (_: unknown, row: (typeof revisionMatrix)[number]) => {
                  const cell = row.cells[String(r.id)];
                  return cell ? (
                    <Link to={`/registrations/${cell.registrationId}`}>
                      <StatusBadge status={cell.status} missingCount={cell.missingCount} />
                    </Link>
                  ) : (
                    <Link
                      aria-label={`${row.name} ${r.name} + 추가`}
                      to={`${addPath}?revision=${r.id}&system=${row.systemId}`}
                    >
                      + 추가
                    </Link>
                  );
                },
              })),
            ]}
          />
        )}
      </Card>
    </Space>
  );
}
