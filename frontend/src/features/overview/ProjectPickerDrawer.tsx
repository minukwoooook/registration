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
      aria-label={`${system.name} · Choose a Project`}
      styles={{ body: { padding: "22px 28px 32px" } }}
    >
      <div className="reg-work-drawer-eyebrow">Add System to a Project</div>
      <h2 className="reg-work-drawer-title">{system.name} · Choose a Project</h2>
      <p className="reg-work-drawer-sub">
        {system.scope === "P"
          ? "Choose a Project. Where it's already added, you'll go to Enter details."
          : "Choose a Project. You'll pick the Revision on the next screen."}
      </p>
      <p className="reg-work-note-box">
        Current Project range · {status === "all" ? "All" : "Ongoing"} ·{" "}
        {team === "mine" ? "My team" : "All teams"}
      </p>
      <Input
        className="reg-search"
        aria-label="Search Projects to add to"
        placeholder="Search by Project name or code"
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
          const go = reg ? "Enter details" : "Select";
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
          No Projects match. Change the search or the list&apos;s Project filters.
        </p>
      )}
    </Drawer>
  );
}
