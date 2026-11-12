import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Button, Checkbox, Select, Spin, Typography, message } from "antd";
import { TabIntro } from "./TabIntro";
import { useState } from "react";
import { apiFetch } from "../../api/client";
import type { PivotSql, VersionSummary } from "../../api/types";
import { C } from "../../app/theme";

// S8 → PIVOT SQL (spec.md → PIVOT SQL 복사, ADR-0015; canvas A9): the owner's wide-format SQL
// over V_REG_VALUE for one version and Section.
export function PivotTab({ systemId }: { systemId: number }) {
  const versions = useQuery({
    queryKey: ["admin", "versions", systemId],
    queryFn: () => apiFetch<VersionSummary[]>(`/admin/systems/${systemId}/versions`),
  });
  const published = (versions.data ?? []).filter((v) => v.versionNo != null);
  const [versionNo, setVersionNo] = useState<number | null>(null);
  const [section, setSection] = useState("common");
  const [activeOnly, setActiveOnly] = useState(true);
  const no = versionNo ?? published[0]?.versionNo ?? null;
  const pivot = useQuery({
    queryKey: ["admin", "pivot", systemId, no, section, activeOnly],
    enabled: no != null,
    placeholderData: keepPreviousData,
    queryFn: () =>
      apiFetch<PivotSql>(
        `/admin/systems/${systemId}/pivot-sql?version=${no}&section=${section}&activeOnly=${activeOnly}`,
      ),
  });
  if (versions.isPending) return <Spin />;
  if (no == null) return <Typography.Text type="secondary">발행된 버전이 없습니다</Typography.Text>;
  const copy = async () => {
    await navigator.clipboard.writeText(pivot.data!.sql);
    message.success("복사했습니다");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <TabIntro title="PIVOT SQL" desc="발행한 버전의 Input을 열로 조회하는 SQL을 확인합니다." />
      <div
        style={{
          background: "#fff",
          border: `1px solid ${C.line}`,
          borderRadius: 8,
          padding: "14px 16px",
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <b>담당자용 PIVOT SQL</b>
          <Typography.Text type="secondary">
            V_REG_VALUE를 이 System의 Input 열로 펼친 조회문
          </Typography.Text>
          <span style={{ flexGrow: 1 }} />
          <span style={{ fontSize: 12, color: C.textStrong }}>기준 버전</span>
          <Select
            aria-label="기준 버전"
            size="small"
            value={no}
            onChange={(v) => {
              setVersionNo(v);
              setSection("common");
            }}
            options={published.map((v) => ({ value: v.versionNo!, label: `v${v.versionNo}` }))}
            style={{ width: 80 }}
          />
          <span style={{ fontSize: 12, color: C.textStrong }}>Section</span>
          <Select
            aria-label="Section"
            size="small"
            value={section}
            onChange={setSection}
            options={(pivot.data?.sections ?? []).map((s) => ({
              value: s.sectionKey,
              label: s.name,
            }))}
            style={{ width: 140 }}
          />
          <Checkbox checked={activeOnly} onChange={(e) => setActiveOnly(e.target.checked)}>
            등록 완료만
          </Checkbox>
          <Button type="primary" size="small" disabled={!pivot.data} onClick={copy}>
            복사
          </Button>
        </div>
        {pivot.data ? (
          <pre
            className="mono"
            style={{
              margin: 0,
              fontSize: 12,
              background: "#f6f7f9",
              border: `1px solid ${C.line}`,
              borderRadius: 6,
              padding: "12px 14px",
              lineHeight: 1.6,
              whiteSpace: "pre-wrap",
            }}
          >
            {pivot.data.sql}
          </pre>
        ) : (
          <Spin />
        )}
        <div style={{ fontSize: 12, color: C.muted }}>
          Item별 Input Group을 고르면 ITEM_NAME 열이 붙고 Item마다 1행 · 여러 값은 순서대로 ", "로
          이음 · 열 이름은 Input Key(큰따옴표)
        </div>
      </div>
    </div>
  );
}
