import { ArrowRightOutlined, PlusOutlined, QuestionCircleOutlined } from "@ant-design/icons";
import { Button, Table, Tooltip } from "antd";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { OverviewChip, OverviewRow, OverviewSystemRow } from "../../api/types";
import { StatusBadge } from "../../components/StatusBadge";
import { projectTasks, systemTasks, type WorkTask } from "./overviewTasks";

const SCOPE_LABEL: Record<string, string> = { P: "Project 공통", PR: "Revision별" };
export const NO_TASK = "현재 범위에 입력·추가 요청이 없습니다.";
const revLabel = (name: string | null) => name ?? "Project 공통";

/** Today in the browser's time zone, `YYYY-MM-DD` (PRA 경과). */
function today(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** A 남은 일 card: → S5 (정보 입력) or → S4 (추가하기). Overdue is outlined red. */
function TaskCard({ task, onLeave }: { task: WorkTask; onLeave: () => void }) {
  const verb = task.kind === "INCOMPLETE" ? "정보 입력" : "추가하기";
  const overdue = task.daysLeft != null && task.daysLeft < 0;
  return (
    <Link
      to={task.to}
      onClick={onLeave}
      className={`reg-work-task${overdue ? " reg-work-task-overdue" : ""}`}
      aria-label={`${task.title} ${revLabel(task.revisionName)} ${verb}`}
    >
      <span className="reg-work-task-main">
        <span className="reg-work-task-target">
          {task.title}
          <span className="reg-work-task-rev">· {revLabel(task.revisionName)}</span>
        </span>
        <span className="reg-work-task-verb">
          {verb} <ArrowRightOutlined aria-hidden />
        </span>
      </span>
      <span className={`reg-work-task-reason${task.daysLeft != null ? " reg-due" : ""}`}>
        {task.reason}
      </span>
    </Link>
  );
}

/** The first `limit` items, and a link-like toggle for the rest. */
function More<T>({
  items,
  limit,
  more,
  less,
  render,
}: {
  items: T[];
  limit: number;
  more: string;
  less: string;
  render: (item: T) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const shown = open ? items : items.slice(0, limit);
  return (
    <>
      {shown.map(render)}
      {items.length > limit && (
        <button
          type="button"
          className="reg-link-button reg-work-more"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? less : more}
        </button>
      )}
    </>
  );
}

function TaskList({
  tasks,
  empty,
  onLeave,
}: {
  tasks: WorkTask[];
  empty: ReactNode;
  onLeave: () => void;
}) {
  return (
    <div className="reg-work-tasks">
      {tasks.length ? (
        <More
          items={tasks}
          limit={2}
          more="남은 일 모두 보기"
          less="접기"
          render={(t) => <TaskCard key={t.key} task={t} onLeave={onLeave} />}
        />
      ) : (
        <div className="reg-work-none">{empty}</div>
      )}
    </div>
  );
}

function PraHeader() {
  return (
    <span className="reg-work-pra-head">
      PRA Date
      <Tooltip
        trigger={["hover", "focus"]}
        styles={{ root: { maxWidth: 340 } }}
        title={
          <div style={{ fontSize: 12 }}>
            <b>PRA Date · 기본 지원 종료일</b>
            <p style={{ margin: "6px 0 0" }}>
              지원 종료일을 따로 정하지 않은 System은 Project의 PRA Date를 기본 종료일로 씁니다. 이
              날짜가 지난 뒤 상태를 다시 계산하면 지원 종료가 되고, 필수 입력이 남아 있으면 미완료
              종료로 표시합니다.
            </p>
            <p style={{ margin: "6px 0 0" }}>
              종료일을 따로 정한 System은 그 날짜를 따르고, 비활성 System은 비활성을 유지합니다. PRA
              미정이면 기본 종료일이 없습니다.
            </p>
          </div>
        }
      >
        <button type="button" className="reg-help-button" aria-label="PRA Date 설명">
          <QuestionCircleOutlined aria-hidden />
        </button>
      </Tooltip>
    </span>
  );
}

type ProjectTableProps = {
  rows: OverviewRow[];
  productType: (code: string) => string;
  /** Called before a link leaves S1 (keeps the list address for the way back). */
  onLeave: () => void;
  onPreview: (row: OverviewRow) => void;
  empty: ReactNode;
};

// S1 Project 기준 보기 (screens.md → S1): Project · Revision · 남은 일 · PRA Date · System.
// Only the Project name opens the hub (ADR-0038).
export function ProjectTable({ rows, productType, onLeave, onPreview, empty }: ProjectTableProps) {
  const now = today();
  return (
    <div className="reg-work-table">
      <Table<OverviewRow>
        rowKey="projectId"
        pagination={false}
        dataSource={rows}
        scroll={{ x: 735 }}
        tableLayout="fixed"
        locale={{ emptyText: empty }}
        columns={[
          {
            title: "Project",
            key: "project",
            width: "21%",
            render: (_, r) => (
              <div>
                <Link to={`/projects/${r.projectId}`} onClick={onLeave} className="reg-work-name">
                  {r.plmName ?? r.displayName} <ArrowRightOutlined aria-hidden />
                </Link>
                {r.plmName && <div className="reg-sub">{r.displayName}</div>}
                <div className="reg-work-tags">
                  {r.productType && (
                    <span className="reg-work-tag">{productType(r.productType)}</span>
                  )}
                  <span className="reg-work-state">
                    {r.status === "CLOSED" ? "종료" : "진행 중"}
                  </span>
                </div>
              </div>
            ),
          },
          {
            title: "Revision",
            key: "revisions",
            width: "15%",
            render: (_, r) =>
              r.revisions.length ? (
                <ul className="reg-work-revs" aria-label={`${r.displayName} Revision`}>
                  {r.revisions.map((v) => (
                    <li key={v.revisionId}>{v.name}</li>
                  ))}
                </ul>
              ) : (
                <span className="reg-work-none">추가한 Revision 없음</span>
              ),
          },
          {
            title: "남은 일",
            key: "tasks",
            width: "37%",
            render: (_, r) => (
              <TaskList
                tasks={projectTasks(r)}
                onLeave={onLeave}
                empty={
                  r.counts.registered === 0 && !r.tasks.length
                    ? "추가한 System이 없습니다."
                    : NO_TASK
                }
              />
            ),
          },
          {
            title: <PraHeader />,
            key: "praDate",
            width: "13%",
            render: (_, r) => (
              <div>
                <div className="reg-work-pra">{r.praDate ?? "PRA 미정"}</div>
                {r.praDate && r.praDate < now && <div className="reg-work-note">PRA 경과</div>}
              </div>
            ),
          },
          {
            title: "System",
            key: "system",
            width: "14%",
            render: (_, r) => (
              <div className="reg-work-actions">
                <Button
                  size="small"
                  aria-label={`${r.displayName} System 보기`}
                  aria-haspopup="dialog"
                  style={{ fontSize: 11 }}
                  onClick={() => onPreview(r)}
                >
                  System 보기
                </Button>
                <Link
                  to={`/projects/${r.projectId}/systems/new`}
                  onClick={onLeave}
                  className="reg-work-add"
                  aria-label={`${r.displayName} System 추가`}
                >
                  <PlusOutlined aria-hidden /> System 추가
                </Link>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}

/** The Registrations of one System, by Project (→ S5 each). */
function byProject(chips: OverviewChip[]) {
  const groups = new Map<
    number,
    { projectId: number; displayName: string; chips: OverviewChip[] }
  >();
  for (const c of chips) {
    if (c.registrationId == null) continue;
    const g = groups.get(c.projectId) ?? {
      projectId: c.projectId,
      displayName: c.displayName,
      chips: [],
    };
    g.chips.push(c);
    groups.set(c.projectId, g);
  }
  return [...groups.values()];
}

type SystemTableProps = {
  rows: OverviewSystemRow[];
  /** The System Group of a System, as the screen writes it (미분류 too). */
  groupOf: (systemId: number) => string;
  onLeave: () => void;
  onPick: (row: OverviewSystemRow) => void;
  empty: ReactNode;
};

// S1 System 기준 보기 (screens.md → S1): System · 추가된 Project · Revision · 남은 일.
export function SystemTable({ rows, groupOf, onLeave, onPick, empty }: SystemTableProps) {
  return (
    <div className="reg-work-table">
      <Table<OverviewSystemRow>
        rowKey="systemId"
        pagination={false}
        dataSource={rows}
        scroll={{ x: 735 }}
        tableLayout="fixed"
        locale={{ emptyText: empty }}
        columns={[
          {
            title: "System",
            key: "name",
            width: "21%",
            render: (_, s) => (
              <div>
                <Link to={`/systems/${s.systemId}`} onClick={onLeave} className="reg-work-name">
                  {s.name}
                </Link>
                <div className="reg-work-note">
                  {groupOf(s.systemId)}
                  <br />
                  {SCOPE_LABEL[s.scope]}
                </div>
                <Button
                  size="small"
                  icon={<PlusOutlined aria-hidden />}
                  style={{ marginTop: 10, fontSize: 11 }}
                  aria-label={`${s.name} Project에 추가`}
                  aria-haspopup="dialog"
                  onClick={() => onPick(s)}
                >
                  Project에 추가
                </Button>
              </div>
            ),
          },
          {
            title: "추가된 Project · Revision",
            key: "projects",
            width: "44%",
            render: (_, s) => {
              const groups = byProject(s.chips);
              return (
                <div className="reg-work-projects">
                  {groups.length ? (
                    <More
                      items={groups}
                      limit={3}
                      more="Project 모두 보기"
                      less="Project 목록 접기"
                      render={(g) => (
                        <div key={g.projectId} className="reg-work-project">
                          <div className="reg-work-project-head">
                            <Link to={`/projects/${g.projectId}`} onClick={onLeave}>
                              {g.displayName}
                            </Link>
                          </div>
                          <div className="reg-work-regs">
                            {g.chips.map((c) => (
                              <Link
                                key={c.registrationId}
                                to={`/registrations/${c.registrationId}`}
                                onClick={onLeave}
                                className="reg-work-reg"
                                aria-label={`${s.name} ${g.displayName} ${revLabel(c.revisionName)} 정보 입력`}
                              >
                                <span>{revLabel(c.revisionName)}</span>
                                <StatusBadge
                                  status={c.status!}
                                  missingCount={c.missingCount ?? 0}
                                />
                                <ArrowRightOutlined aria-hidden />
                              </Link>
                            ))}
                          </div>
                        </div>
                      )}
                    />
                  ) : (
                    <div className="reg-work-none">현재 범위에 추가된 Project가 없습니다.</div>
                  )}
                </div>
              );
            },
          },
          {
            title: "남은 일",
            key: "tasks",
            width: "35%",
            render: (_, s) => <TaskList tasks={systemTasks(s)} onLeave={onLeave} empty={NO_TASK} />,
          },
        ]}
      />
    </div>
  );
}
