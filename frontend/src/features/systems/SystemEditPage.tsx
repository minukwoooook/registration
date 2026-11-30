import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Space, Spin, Tabs, Tag, Typography } from "antd";
import { useCallback, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { UnorderedListOutlined } from "@ant-design/icons";
import { ParentLink } from "../../components/ParentLink";
import { apiFetch } from "../../api/client";
import type { SystemInfo } from "../../api/types";
import { C, STATE, TITLE } from "../../app/theme";
import { useLeaveGuard } from "../../app/useLeaveGuard";
import { BasicTab } from "./BasicTab";
import { DefaultsTab } from "./DefaultsTab";
import { DepsTab } from "./DepsTab";
import { HealthTab } from "./HealthTab";
import { InputsTab } from "./InputsTab";
import { PivotTab } from "./PivotTab";
import { SyncTab } from "./SyncTab";
import { VersionsTab } from "./VersionsTab";

/** Tabs whose edits survive moving to another tab (screens.md → S8). The others load afresh
 * each time they are shown. */
const KEPT = new Set(["basic", "inputs", "sync"]);

// S8 System 편집 (/admin/systems/:sid?tab=). The tab lives in the URL.
export function SystemEditPage() {
  const sid = Number(useParams().sid);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const key = ["admin", "system", sid];
  const system = useQuery({
    queryKey: key,
    queryFn: () => apiFetch<SystemInfo>(`/admin/systems/${sid}`),
  });
  const reload = () => {
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ["admin", "systems"] });
  };
  // Tabs stay mounted, so each keeps its edits; the page knows which ones are unsaved.
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const reportDirty = useCallback(
    (tab: string) => (d: boolean) => setDirty((x) => (x[tab] === d ? x : { ...x, [tab]: d })),
    [],
  );
  const basicDirty = useMemo(() => reportDirty("basic"), [reportDirty]);
  const inputsDirty = useMemo(() => reportDirty("inputs"), [reportDirty]);
  const syncDirty = useMemo(() => reportDirty("sync"), [reportDirty]);
  const location = useLocation();
  const [previewPublished, setPreviewPublished] = useState(false);
  const previewShown = useCallback(() => setPreviewPublished(false), []);
  // One guard for the page: moving between tabs keeps the edits, so it is not leaving.
  useLeaveGuard(Object.values(dirty).some(Boolean), { allowSearchChange: true });

  if (!system.data) return <Spin />;
  const s = system.data;
  const label = (tab: string, text: string) => (
    <>
      {text}
      {dirty[tab] && (
        <span
          role="img"
          aria-label="저장하지 않은 변경"
          style={{
            display: "inline-block",
            width: 6,
            height: 6,
            borderRadius: "50%",
            background: C.warn,
            marginLeft: 6,
            verticalAlign: "middle",
          }}
        />
      )}
    </>
  );
  const items = [
    {
      key: "basic",
      label: label("basic", "기본 정보"),
      children: (
        <BasicTab
          key={s.updatedAt}
          system={s}
          onGoInputs={() => setParams({ tab: "inputs" })}
          onDirtyChange={basicDirty}
          onSaved={reload}
          onDeleted={() => {
            qc.invalidateQueries({ queryKey: ["admin", "systems"] });
            navigate("/admin/systems");
          }}
        />
      ),
    },
    {
      key: "inputs",
      label: label("inputs", "입력 정의"),
      children: (
        <InputsTab
          system={s}
          onDirtyChange={inputsDirty}
          basicDirty={dirty.basic ?? false}
          onGoBasic={() => setParams({ tab: "basic" })}
          onChanged={reload}
          onPublished={(versionNo) => {
            reload();
            qc.invalidateQueries({ queryKey: ["admin", "versions", sid] });
            // Only this move shows the first-publish box (screens.md → 버전 · 일괄 적용).
            setParams({ tab: "versions" }, { state: { firstPublished: versionNo === 1 } });
          }}
          previewPublished={previewPublished}
          onPreviewShown={previewShown}
        />
      ),
    },
    { key: "deps", label: "선후행 · 연결", children: <DepsTab system={s} /> },
    { key: "defaults", label: "기본 적용 · 알람", children: <DefaultsTab system={s} /> },
    { key: "health", label: "상태 체크", children: <HealthTab systemId={sid} scope={s.scope} /> },
    {
      key: "sync",
      label: label("sync", "Sync"),
      children: <SyncTab system={s} onDirtyChange={syncDirty} />,
    },
    {
      key: "versions",
      label: "버전 · 일괄 적용",
      children: (
        <VersionsTab
          systemId={sid}
          firstPublished={!!(location.state as { firstPublished?: boolean } | null)?.firstPublished}
          inUse={s.use}
          onGo={(to) => {
            if (to === "inputs-preview") setPreviewPublished(true);
            setParams({ tab: to === "inputs-preview" ? "inputs" : to });
          }}
        />
      ),
    },
    { key: "pivot", label: "PIVOT SQL", children: <PivotTab systemId={sid} /> },
  ].map((t) => ({ ...t, destroyOnHidden: !KEPT.has(t.key) }));
  const tab = items.some((t) => t.key === params.get("tab")) ? params.get("tab")! : "basic";

  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      <ParentLink
        to="/admin/systems"
        text="System 목록으로"
        label="System 목록으로 이동"
        icon={<UnorderedListOutlined />}
        style={{ fontSize: 12 }}
      />
      <div className="reg-card-head" style={{ gap: 10 }}>
        <Typography.Title level={1} style={TITLE}>
          {s.systemName}
        </Typography.Title>
        <span className="mono" style={{ color: C.muted }}>
          {s.systemCode}
        </span>
        <Tag variant="filled">{s.scope}</Tag>
        {s.latestVersionNo != null ? (
          <Tag variant="filled" style={{ background: STATE.ok.bg, color: STATE.ok.fg }}>
            {`발행 v${s.latestVersionNo}`}
          </Tag>
        ) : (
          <Tag variant="filled" style={{ background: STATE.need.bg, color: STATE.need.fg }}>
            미발행
          </Tag>
        )}
      </div>
      <Typography.Text type="secondary" style={{ fontSize: 13, marginTop: -6 }}>
        {[
          `담당 ${s.owners.map((o) => o.name).join(", ") || "없음"}`,
          `등록 ${s.registrations.total}`,
          ...(s.systemGroup ? [s.systemGroup] : []),
          ...(s.latestVersionNo == null ? ["아직 사용자가 사용할 수 없습니다"] : []),
          ...(s.use ? [] : ["사용 중지"]),
        ].join(" · ")}
      </Typography.Text>
      <Tabs
        type="card"
        className="reg-system-tabs"
        activeKey={tab}
        onChange={(t) => setParams({ tab: t })}
        items={items}
      />
    </Space>
  );
}
