import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, Empty, Result, Space, Spin } from "antd";
import { Link, useNavigate, useParams } from "react-router";
import { apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { Hub } from "../../api/types";
import { StepIndicator } from "../../components/StepIndicator";
import { ProjectInfoCard } from "./ProjectInfoCard";
import { RevisionHeaders } from "./RevisionHeaders";

// S3 Project 허브, 상세 모드 (/projects/:pid). Systems (P4) and Recommendations (P7) fill the
// two System areas later.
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
  const { project, revisions } = hub.data;

  return (
    <Space orientation="vertical" size="middle" style={{ width: "100%" }}>
      <Space size="large">
        <Link to="/overview">← 등록 현황</Link>
        <StepIndicator project revision={revisions.length > 0} system={false} />
      </Space>
      <ProjectInfoCard
        card={project}
        lookups={lookups.data}
        onChanged={reload}
        onDeleted={() => navigate("/overview")}
      />
      <Card size="small" title="Project 공통 System">
        <Empty description="System 등록은 다음 단계(P4)에서 제공합니다" />
      </Card>
      <Card size="small" title="Revision별 System">
        <RevisionHeaders
          projectId={project.id}
          projectCode={project.code}
          source={project.source}
          revisions={revisions}
          onChanged={reload}
        />
      </Card>
    </Space>
  );
}
