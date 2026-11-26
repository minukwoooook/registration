import { ArrowRightOutlined, SearchOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Drawer, Input, Spin } from "antd";
import { useState } from "react";
import { useNavigate } from "react-router";
import { apiFetch } from "../../api/client";
import type { Overview, OverviewSystemRow } from "../../api/types";
import { C } from "../../app/theme";
import { STATUS_TEXT } from "../../components/statusText";

type Props = {
  system: OverviewSystemRow;
  /** The S1 Project filters the choices follow. */
  team: string;
  status: string;
  q: string;
  productType: (code: string) => string;
  onClose: () => void;
  onLeave: () => void;
};

// S1 System 기준 [+ Project에 추가] (screens.md → S1): pick a Project of the list's Project
// filters. A P System already added there opens its S5; otherwise S4 with this System picked.
export function ProjectPickerDrawer({
  system,
  team,
  status,
  q,
  productType,
  onClose,
  onLeave,
}: Props) {
  const navigate = useNavigate();
  const [search, setSearch] = useState(q);
  const query = new URLSearchParams({ view: "project", team, status });
  if (search.trim()) query.set("q", search.trim());
  const data = useQuery({
    queryKey: ["overview", query.toString()],
    queryFn: () => apiFetch<Overview>(`/overview?${query}`),
  });
  // A P System has one Registration per Project; the System row's chips hold them.
  const existing = new Map(
    system.scope === "P"
      ? system.chips.filter((c) => c.registrationId != null).map((c) => [c.projectId, c] as const)
      : [],
  );
  const pick = (projectId: number) => {
    const reg = existing.get(projectId);
    onLeave();
    navigate(
      reg
        ? `/registrations/${reg.registrationId}`
        : `/projects/${projectId}/systems/new?system=${system.systemId}`,
    );
  };

  return (
    <Drawer
      open
      onClose={onClose}
      size={560}
      title={null}
      aria-label={`${system.name} · Project 선택`}
      styles={{ body: { padding: "22px 28px 32px" } }}
    >
      <div className="reg-work-drawer-eyebrow">System을 Project에 추가</div>
      <h2 className="reg-work-drawer-title">{system.name} · Project 선택</h2>
      <p className="reg-work-drawer-sub">
        {system.scope === "P"
          ? "추가할 Project를 선택하세요. 이미 추가된 곳은 정보 입력으로 이동합니다."
          : "추가할 Project를 선택하세요. 다음 화면에서 Revision을 선택합니다."}
      </p>
      <p className="reg-work-note-box">
        현재 Project 범위 · {status === "all" ? "전체" : "진행 중"} ·{" "}
        {team === "mine" ? "내 팀" : "전체 팀"}
      </p>
      <Input
        className="reg-search"
        aria-label="추가할 Project 검색"
        placeholder="Project 이름 또는 Code로 검색"
        prefix={<SearchOutlined style={{ color: C.muted }} />}
        allowClear
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        style={{ height: 42 }}
      />
      {!data.data ? (
        <Spin style={{ marginTop: 16 }} />
      ) : data.data.rows.length ? (
        data.data.rows.map((r) => {
          const reg = existing.get(r.projectId);
          const name = r.plmName ?? r.displayName;
          const go = reg ? "정보 입력으로" : "선택";
          return (
            <button
              key={r.projectId}
              type="button"
              className="reg-work-choice"
              aria-label={`${name} ${go}`}
              onClick={() => pick(r.projectId)}
            >
              <span>
                <strong>{name}</strong>
                <small>
                  {[
                    r.displayName,
                    r.productType && productType(r.productType),
                    reg && (STATUS_TEXT[reg.status as keyof typeof STATUS_TEXT] ?? reg.status),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>
              <span className="reg-work-choice-go">
                {go} <ArrowRightOutlined aria-hidden />
              </span>
            </button>
          );
        })
      ) : (
        <p style={{ padding: "28px 0", color: C.muted, fontSize: 12 }}>
          조건에 맞는 Project가 없습니다. 검색어나 목록의 Project 필터를 바꿔보세요.
        </p>
      )}
    </Drawer>
  );
}
