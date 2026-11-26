import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, Input, Result, Space, Spin, Typography } from "antd";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { TableOutlined } from "@ant-design/icons";
import { ParentLink } from "../../components/ParentLink";
import { apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { Hub, HubMatrixRow } from "../../api/types";
import { overviewUrl } from "../../app/overviewReturn";
import { C, linkButton, needButton } from "../../app/theme";
import { StatusBadge } from "../../components/StatusBadge";
import { HubSystemTable } from "./HubSystemTable";
import { remainingWork } from "./hubRows";
import { ProjectInfoCard } from "./ProjectInfoCard";
import { RemainingWork } from "./RemainingWork";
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

// A registered cell links to its input screen. 입력 필요 is drawn as a button, not a badge, so it
// reads as something to press (screens.md → S3); the other statuses stay quiet badges.
function StatusLink({
  registrationId,
  status,
  missingCount,
}: {
  registrationId: number;
  status: string;
  missingCount: number;
}) {
  return (
    <Link
      to={`/registrations/${registrationId}`}
      className={status === "INCOMPLETE" ? undefined : "reg-status-link"}
    >
      {status === "INCOMPLETE" ? (
        <span className="reg-need-btn" style={needButton}>
          {missingCount > 0 ? `입력하기 · 필수 ${missingCount} ›` : "입력하기 ›"}
        </span>
      ) : (
        <StatusBadge status={status} missingCount={missingCount} />
      )}
    </Link>
  );
}

const note = (text: string) => (
  <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginBottom: 10 }}>
    {text}
  </Typography.Text>
);

// S3 Project 허브, 상세 모드 (/projects/:pid): the 남은 일 panel (입력 필요, 추가 필요), then the
// registered Project 공통 and Revision별 Systems in tables of the same shape (System Group →
// System → status). There is no recommendation card (spec.md → Project 허브).
export function ProjectHubPage() {
  const pid = Number(useParams().pid);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const lookups = useLookups();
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
  const found = (r: HubMatrixRow) => r.name.toLowerCase().includes(q.trim().toLowerCase());
  // what a delete removes, counted on the unfiltered matrix, any status
  const perRevision = Object.fromEntries(
    revisions.map((r) => [
      r.id,
      revisionMatrix.filter((row) => row.cells[String(r.id)]?.registrationId != null).length,
    ]),
  );
  const registrationCount =
    registeredCommon.length + Object.values(perRevision).reduce((a, b) => a + b, 0);
  const { needInputCount, needAdd } = remainingWork(hub.data);

  return (
    <Space orientation="vertical" size={14} style={{ width: "100%" }}>
      <ParentLink to={overviewUrl()} text="Project System 현황으로" icon={<TableOutlined />} />
      <ProjectInfoCard
        card={project}
        lookups={lookups.data}
        registrationCount={registrationCount}
        onChanged={reload}
        onDeleted={() => navigate("/overview")}
      />
      {/* In registration order: Revision별 Systems need a Revision first (screens.md → S3). */}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        <Button type="primary" style={linkButton(true)} onClick={() => setAddingRevision(true)}>
          + Revision 추가
        </Button>
        {/* One way in: S4 lists every System, Project 공통 and Revision별 alike. */}
        <Link to={addPath} style={linkButton(true)}>
          + System 추가
        </Link>
      </div>
      <RemainingWork needInputCount={needInputCount} needAdd={needAdd} addPath={addPath} />
      {addingRevision && (
        <RevisionAddDialog
          projectId={project.id}
          projectCode={project.code}
          fromErp={project.source === "ERP"}
          added={revisions.map((r) => r.name)}
          onDone={() => {
            setAddingRevision(false);
            reload();
          }}
          onCancel={() => setAddingRevision(false)}
        />
      )}
      <Card size="small" title="Project 공통 System">
        {note("Revision과 관계없이 Project에 한 번 추가하는 System")}
        <HubSystemTable
          rows={registeredCommon}
          columns={[{ key: "status", title: "상태" }]}
          empty="추가된 공통 System이 없습니다"
          renderCell={(s) => (
            <StatusLink
              registrationId={s.registrationId!}
              status={s.status!}
              missingCount={s.missingCount ?? 0}
            />
          )}
        />
      </Card>
      <Card
        size="small"
        title="Revision별 System"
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
        {note(
          "EVT0, EVT1처럼 개발 차수마다 추가하는 System. Revision이 없으면 먼저 [+ Revision 추가]로 만드세요",
        )}
        <RevisionHeaders
          revisions={revisions}
          onChanged={reload}
          rows={revisionMatrix.filter(found)}
          registrationCounts={perRevision}
          renderCell={(row, r) => {
            const cell = row.cells[String(r.id)];
            if (cell?.registrationId != null) {
              return (
                <StatusLink
                  registrationId={cell.registrationId}
                  status={cell.status!}
                  missingCount={cell.missingCount ?? 0}
                />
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
    </Space>
  );
}
