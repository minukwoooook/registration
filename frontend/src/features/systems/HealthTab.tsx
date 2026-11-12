import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, Radio, Space, Spin, Typography } from "antd";
import { SavedUseTag, TabIntro } from "./TabIntro";
import { useState } from "react";
import { Link } from "react-router";
import { apiFetch } from "../../api/client";
import { describeRejection } from "../../api/queryRejection";
import type { HealthQuery } from "../../api/types";
import { HealthBadge, HeatSquare } from "../../components/HealthBadge";
import { QueryEditor } from "../../components/QueryEditor";
import { C } from "../../app/theme";

const time = (at: string | null | undefined) => (at ? at.slice(0, 16).replace("T", " ") : "");

type Scope = "P" | "PR";
// The example written when the check is turned on with no query; the server refuses to save it
// while any placeholder is left (spec → 시스템 현황 (Health Check) 페이지).
const PLACEHOLDERS = ["<STATUS_COLUMN>", "<MESSAGE_COLUMN>", "<YOUR_STATUS_TABLE>"];
const example = (scope: Scope) =>
  "SELECT <STATUS_COLUMN> AS STATUS, <MESSAGE_COLUMN> AS MESSAGE\n" +
  "FROM <YOUR_STATUS_TABLE>\nWHERE PROJECT = :project_code" +
  (scope === "PR" ? " AND REVISION = :revision" : "");

// S8 → 상태 체크 (canvas A7). The query is not versioned: saved at once and used from the next
// check (spec → 시스템 현황 (Health Check) 페이지).
export function HealthTab({ systemId, scope }: { systemId: number; scope: Scope }) {
  const key = ["admin", "health-query", systemId];
  const qc = useQueryClient();
  const data = useQuery({
    queryKey: key,
    queryFn: () => apiFetch<HealthQuery>(`/admin/systems/${systemId}/health-query`),
  });
  if (!data.data) return <Spin />;
  return (
    <Editor
      key={data.data.sqlText ?? ""}
      systemId={systemId}
      scope={scope}
      data={data.data}
      onSaved={(next) => {
        qc.setQueryData(key, next);
        qc.invalidateQueries({ queryKey: ["admin", "system", systemId] });
        qc.invalidateQueries({ queryKey: ["admin", "systems"] });
      }}
    />
  );
}

type EditorProps = {
  systemId: number;
  scope: Scope;
  data: HealthQuery;
  onSaved: (next: HealthQuery) => void;
};

function Editor({ systemId, scope, data, onSaved }: EditorProps) {
  const [sql, setSql] = useState(data.sqlText ?? "");
  const [use, setUse] = useState(data.use);
  const choose = (next: boolean) => {
    setUse(next);
    if (next && !sql.trim()) setSql(example(scope));
    if (!next && sql === example(scope)) setSql("");
  };
  const left = PLACEHOLDERS.filter((p) => sql.toUpperCase().includes(p));
  const save = useMutation({
    meta: { silent: true },
    mutationFn: () =>
      apiFetch<HealthQuery>(`/admin/systems/${systemId}/health-query`, {
        method: "PUT",
        body: { sqlText: sql.trim() ? sql : null, use },
      }),
    onSuccess: onSaved,
  });
  const errors = save.isError ? (describeRejection(save.error) ?? [save.error.message]) : null;

  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      <TabIntro
        title="상태 체크"
        desc="등록 완료인 System이 실제로 정상 지원되고 있는지 확인합니다."
        note="상태 체크는 System 단위 설정입니다. 이 탭에서 별도로 저장하며 Input Draft 저장·버전 발행에 포함되지 않습니다."
      />
      <div className="reg-side-layout">
        <Card styles={{ body: { padding: "14px 16px" } }}>
          <Space orientation="vertical" size={10} style={{ width: "100%" }}>
            <div className="reg-card-head">
              <Typography.Text strong className="reg-nowrap">
                상태 체크 쿼리
              </Typography.Text>
              <Radio.Group
                className="reg-nowrap"
                optionType="button"
                buttonStyle="solid"
                value={use}
                onChange={(e) => choose(e.target.value)}
                options={[
                  { value: true, label: "사용" },
                  { value: false, label: "사용 안 함" },
                ]}
              />
              <SavedUseTag use={data.use} />
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                사용 안 함이면 시스템 현황에서 "정상(체크 없음)"
              </Typography.Text>
            </div>
            <QueryEditor
              purpose="HEALTH"
              value={sql}
              onChange={setSql}
              errors={errors}
              healthSystemId={systemId}
              testOff={use ? undefined : "사용으로 바꾸면 테스트할 수 있습니다"}
            />
            <Space wrap>
              <Button
                type="primary"
                onClick={() => save.mutate()}
                loading={save.isPending}
                disabled={left.length > 0}
              >
                저장
              </Button>
              {left.length > 0 ? (
                <Typography.Text type="warning" style={{ fontSize: 12 }}>
                  예제에서 바꿀 곳: {left.join(", ")}
                </Typography.Text>
              ) : (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  쿼리는 System 단위 설정(버전 관리 대상 아님) · 저장하면 다음 체크부터 적용
                </Typography.Text>
              )}
            </Space>
          </Space>
        </Card>
        <Recent systemId={systemId} data={data} />
      </div>
    </Space>
  );
}

function Recent({ systemId, data }: { systemId: number; data: HealthQuery }) {
  const { recent, items } = data;
  return (
    <Card styles={{ body: { padding: "14px 16px" } }}>
      <Space orientation="vertical" size={8} style={{ width: "100%" }}>
        <Typography.Text strong>최근 결과</Typography.Text>
        <Space size={14}>
          <span>
            <HeatSquare state="ERROR" /> {recent.fail}
          </span>
          <span>
            <HeatSquare state="WARNING" /> {recent.warn}
          </span>
          <span>
            <HeatSquare state="OK" /> {recent.ok}
          </span>
          {recent.lastCheckedAt && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              마지막 {time(recent.lastCheckedAt)}
            </Typography.Text>
          )}
        </Space>
        {items.length === 0 && (
          <Typography.Text type="secondary">아직 체크 결과가 없습니다</Typography.Text>
        )}
        {items.map((i) => (
          <div
            key={i.registrationId}
            data-testid="recent-item"
            style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}
          >
            <HealthBadge status={i.status} />
            <Link to={`/registrations/${i.registrationId}`} style={{ fontWeight: 600 }}>
              {i.label}
            </Link>
            <span style={{ color: C.muted }}>
              {[i.message, i.streak > 0 ? `${i.streak}회 연속` : null].filter(Boolean).join(" · ")}
            </span>
          </div>
        ))}
        <Link to={`/health?team=all&systemIds=${systemId}`}>시스템 현황에서 보기 →</Link>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          FAIL 연속 2회 시 담당자에게 메일
        </Typography.Text>
      </Space>
    </Card>
  );
}
