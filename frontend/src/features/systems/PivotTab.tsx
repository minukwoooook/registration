import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Button, Checkbox, Select, Spin, Typography, message } from "antd";
import { TabIntro } from "./TabIntro";
import { useState } from "react";
import { apiFetch } from "../../api/client";
import type { PivotSql, VersionSummary } from "../../api/types";
import { C } from "../../app/theme";

// S8 → PIVOT SQL (spec.md → 조회 SQL 복사, ADR-0015; canvas A9): the owner's wide-format SQL
// over V_REG_VALUE for one version and Section, and the value-list SQL for the whole System.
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
  const copy = async (sql: string) => {
    await navigator.clipboard.writeText(sql);
    message.success("복사했습니다");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <TabIntro
          title="조회 SQL"
          desc="System 담당자가 이 System의 값을 조회할 SQL을 복사합니다."
        />
        {/* applies to both SQLs below */}
        <Checkbox checked={activeOnly} onChange={(e) => setActiveOnly(e.target.checked)}>
          등록 완료만
        </Checkbox>
      </div>
      <div style={CARD}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <b>값 목록 SQL</b>
          <Typography.Text type="secondary">
            System 전체 Section · 값 1개당 1행 · 값 열은 INPUT_DATA
          </Typography.Text>
          <span style={{ flexGrow: 1 }} />
          <Button
            type="primary"
            size="small"
            aria-label="값 목록 SQL 복사"
            disabled={!pivot.data}
            onClick={() => copy(pivot.data!.longSql)}
          >
            복사
          </Button>
        </div>
        {pivot.data ? (
          <pre className="mono" style={PRE}>
            {pivot.data.longSql}
          </pre>
        ) : (
          <Spin />
        )}
        <div style={{ fontSize: 12, color: C.muted }}>
          여러 값은 VALUE_SEQ마다 1행 · 값이 없는 건은 빈 행 1개 · 따르는 버전에 있는 Input만
        </div>
      </div>
      <div style={CARD}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <b>PIVOT SQL</b>
          <Typography.Text type="secondary">
            선택한 버전·Section의 Input을 열로 펼침
          </Typography.Text>
          {/* one group: when narrow, the whole group moves to the next line */}
          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              flexWrap: "nowrap",
              marginLeft: "auto",
            }}
          >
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
            <Button
              type="primary"
              size="small"
              aria-label="PIVOT SQL 복사"
              disabled={!pivot.data}
              onClick={() => copy(pivot.data!.sql)}
            >
              복사
            </Button>
          </span>
        </div>
        {pivot.data ? (
          <pre className="mono" style={PRE}>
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

const CARD: React.CSSProperties = {
  background: "#fff",
  border: `1px solid ${C.line}`,
  borderRadius: 8,
  padding: "14px 16px",
  display: "flex",
  flexDirection: "column",
  gap: 10,
};

const PRE: React.CSSProperties = {
  margin: 0,
  fontSize: 12,
  background: "#f6f7f9",
  border: `1px solid ${C.line}`,
  borderRadius: 6,
  padding: "12px 14px",
  lineHeight: 1.6,
  whiteSpace: "pre-wrap",
};
