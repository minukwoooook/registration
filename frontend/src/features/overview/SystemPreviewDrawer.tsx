import { ArrowRightOutlined, PlusOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Drawer, Spin } from "antd";
import { Link } from "react-router";
import { apiFetch } from "../../api/client";
import type { Hub } from "../../api/types";
import { C, linkButton } from "../../app/theme";
import { StatusBadge } from "../../components/StatusBadge";
import { inGroup } from "../systems/systemGroup";

type Item = {
  systemId: number;
  name: string;
  group: string | null;
  registrationId: number;
  status: string;
  missingCount: number;
};

type Props = {
  project: { projectId: number; name: string; displayName: string };
  /** The S1 System range: a group ("" = all, `__NONE__` = 미분류) and a System. */
  group: string;
  systemId: number | null;
  /** The range as words, when one is set ("Power 그룹 · Perf"). */
  scopeText: string;
  onClose: () => void;
  onLeave: () => void;
};

// S1 System 빠른 확인 (screens.md → S1): the Project's added Systems, Project 공통 and per
// Revision, each → S5. Read from the hub (ADR-0038); the S1 System range is applied here.
export function SystemPreviewDrawer({
  project,
  group,
  systemId,
  scopeText,
  onClose,
  onLeave,
}: Props) {
  const hub = useQuery({
    queryKey: ["hub", project.projectId],
    queryFn: () => apiFetch<Hub>(`/projects/${project.projectId}/hub`),
  });
  const inRange = (s: { systemId: number; group?: string | null }) =>
    inGroup(s.group ?? null, group) && (systemId == null || s.systemId === systemId);

  const sections: { key: string; title: string; items: Item[] }[] = [];
  let total = 0;
  if (hub.data) {
    const common = hub.data.commonSystems.filter((s) => s.registrationId != null);
    total += common.length;
    sections.push({
      key: "common",
      title: "Project 공통",
      items: common.filter(inRange).map((s) => ({
        systemId: s.systemId,
        name: s.name,
        group: s.group ?? null,
        registrationId: s.registrationId!,
        status: s.status!,
        missingCount: s.missingCount ?? 0,
      })),
    });
    for (const rev of hub.data.revisions) {
      const items: Item[] = [];
      for (const row of hub.data.revisionMatrix) {
        const cell = row.cells[String(rev.id)];
        if (cell?.registrationId == null) continue;
        total += 1;
        if (!inRange(row)) continue;
        items.push({
          systemId: row.systemId,
          name: row.name,
          group: row.group ?? null,
          registrationId: cell.registrationId,
          status: cell.status!,
          missingCount: cell.missingCount ?? 0,
        });
      }
      sections.push({ key: String(rev.id), title: rev.name, items });
    }
  }
  const shown = sections.filter((s) => s.items.length);

  return (
    <Drawer
      open
      onClose={onClose}
      size={560}
      title={null}
      aria-label={`${project.name} System 빠른 확인`}
      styles={{ body: { padding: "22px 28px 32px", background: shown.length ? C.bg : "#fff" } }}
      footer={
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <Link
            to={`/projects/${project.projectId}`}
            onClick={onLeave}
            style={{ ...linkButton(), gap: 6 }}
          >
            허브에서 전체 보기 <ArrowRightOutlined aria-hidden />
          </Link>
        </div>
      }
    >
      <div className="reg-work-drawer-eyebrow">System 빠른 확인</div>
      <h2 className="reg-work-drawer-title">{project.name}</h2>
      <p className="reg-work-drawer-sub">
        {project.displayName} · 추가된 System에서 바로 정보를 입력하세요.
      </p>
      {scopeText && (
        <p className="reg-work-note-box">
          S1의 System 범위 적용 중 · {scopeText}
          <br />
          전체 System은 허브에서 확인할 수 있습니다.
        </p>
      )}
      {!hub.data ? (
        <Spin />
      ) : shown.length ? (
        shown.map((sec) => (
          <section key={sec.key} className="reg-work-group" aria-label={sec.title}>
            <h3>{sec.title}</h3>
            {sec.items.map((it) => (
              <div key={it.registrationId} className="reg-work-system">
                <div className="reg-work-system-main">
                  <strong>{it.name}</strong>
                  <small>{it.group ?? "미분류"}</small>
                </div>
                <div className="reg-work-system-actions">
                  <StatusBadge status={it.status} missingCount={it.missingCount} />
                  <Link
                    to={`/registrations/${it.registrationId}`}
                    onClick={onLeave}
                    style={{ ...linkButton(), gap: 6 }}
                    aria-label={`${it.name} ${sec.title} 정보 입력으로`}
                  >
                    정보 입력으로 <ArrowRightOutlined aria-hidden />
                  </Link>
                </div>
              </div>
            ))}
          </section>
        ))
      ) : (
        <div style={{ padding: "28px 0", color: C.muted, fontSize: 12 }}>
          <p style={{ margin: 0 }}>
            {total ? "선택한 범위에 추가된 System이 없습니다." : "아직 추가된 System이 없습니다."}
          </p>
          <Link
            to={`/projects/${project.projectId}/systems/new`}
            onClick={onLeave}
            style={{ ...linkButton(true), marginTop: 16, gap: 6 }}
          >
            <PlusOutlined aria-hidden /> System 추가
          </Link>
        </div>
      )}
    </Drawer>
  );
}
