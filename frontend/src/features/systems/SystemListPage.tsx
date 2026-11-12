import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Form, Input, Modal, Space, Table, Tag, Typography } from "antd";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { Scope, SystemDefaultPtypes, SystemInfo } from "../../api/types";
import { AdminToolbar } from "../../app/AdminLayout";
import { C, STATE } from "../../app/theme";
import { codeFromName } from "./keyGen";
import { OwnerInput } from "./OwnerInput";
import { CodeLabel, ScopeCards } from "./SystemFields";
import { SystemGroupFilter } from "./SystemGroupFilter";
import { SystemGroupInput } from "./SystemGroupInput";
import { inGroup } from "./systemGroup";

const pill = (style: React.CSSProperties) => ({
  display: "inline-flex",
  alignItems: "center",
  height: 20,
  padding: "0 8px",
  borderRadius: 10,
  fontSize: 12,
  fontWeight: 500,
  whiteSpace: "nowrap",
  ...style,
});

// S7 System 목록 (/admin/systems), canvas "S7 System 목록". Registration counts arrive in P9.
export function SystemListPage() {
  const systems = useQuery({
    queryKey: ["admin", "systems"],
    queryFn: () => apiFetch<SystemInfo[]>("/admin/systems"),
  });
  const defaults = useQuery({
    queryKey: ["admin", "default-ptypes"],
    queryFn: () => apiFetch<SystemDefaultPtypes[]>("/admin/default-ptypes"),
  });
  const lookups = useLookups();
  const ptypeName = (code: string) =>
    lookups.data?.productTypes.find((p) => p.code === code)?.name ?? code;
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  const [group, setGroup] = useState("");
  const shown = (systems.data ?? []).filter(
    (s) =>
      inGroup(s.systemGroup, group) && s.systemName.toLowerCase().includes(q.trim().toLowerCase()),
  );

  return (
    <>
      <AdminToolbar>
        <SystemGroupFilter
          groups={lookups.data?.systemGroups ?? []}
          value={group}
          onChange={setGroup}
        />
        <Input
          aria-label="System 이름 검색"
          placeholder="System 이름 검색"
          style={{ width: 200 }}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Button type="primary" onClick={() => setAdding(true)}>
          + 새 System
        </Button>
      </AdminToolbar>
      <Typography.Text type="secondary" style={{ fontSize: 13 }}>
        부서에서 관리하는 System을 정의하고 운영 설정을 관리합니다.
      </Typography.Text>
      <Table
        className="reg-table-compact"
        rowKey="id"
        loading={systems.isPending}
        dataSource={shown}
        locale={{
          emptyText:
            systems.data?.length === 0
              ? "담당 System을 추가해 보세요. 기본 정보를 저장하면 입력 정의 탭으로 이어집니다."
              : undefined,
        }}
        pagination={false}
        scroll={{ x: "max-content" }}
        columns={[
          {
            title: "System Group",
            render: (_, s) =>
              s.systemGroup ?? <Typography.Text type="secondary">미분류</Typography.Text>,
          },
          {
            title: "System",
            render: (_, s) => (
              // An unpublished System resumes at its input definition (screens.md → S7).
              <Link
                to={`/admin/systems/${s.id}${s.latestVersionNo == null ? "?tab=inputs" : ""}`}
                style={{ fontWeight: 600, color: C.text }}
              >
                {s.systemName}
              </Link>
            ),
          },
          {
            title: "Code",
            render: (_, s) => <span className="mono">{s.systemCode}</span>,
          },
          {
            title: "Scope",
            render: (_, s) => <Tag variant="filled">{s.scope}</Tag>,
          },
          { title: "담당", render: (_, s) => s.owners.map((o) => o.name).join(", ") || "─" },
          {
            // 진행 = 입력 필요 + 등록 완료 (screens.md → S7)
            title: "등록 수",
            render: (_, s) => (
              <span
                aria-label={`등록 수 진행 ${s.registrations.ongoing} / 전체 ${s.registrations.total}`}
              >
                {`${s.registrations.ongoing}/${s.registrations.total}`}
              </span>
            ),
          },
          {
            title: "기본 적용",
            render: (_, s) =>
              (defaults.data?.find((d) => d.systemId === s.id)?.productTypes ?? [])
                .map(ptypeName)
                .join(", ") || "─",
          },
          {
            title: "버전",
            render: (_, s) =>
              s.latestVersionNo == null ? (
                <span style={pill({ background: STATE.need.bg, color: STATE.need.fg })}>
                  미발행 · Draft
                </span>
              ) : (
                <Space size={6}>
                  {`발행 v${s.latestVersionNo}`}
                  {s.draftVersionId != null && (
                    <span
                      style={pill({
                        background: C.incBg,
                        color: C.incText,
                        border: `1px solid ${C.incLine}`,
                      })}
                    >
                      Draft
                    </span>
                  )}
                </Space>
              ),
          },
          {
            title: "상태",
            render: (_, s) =>
              s.use ? (
                <span style={pill({ background: C.primary, color: "#fff" })}>사용</span>
              ) : (
                <span
                  style={pill({
                    border: `1px dashed ${C.offLine}`,
                    color: C.muted,
                    textDecoration: "line-through",
                  })}
                >
                  사용 중지
                </span>
              ),
          },
          {
            title: "상태 체크",
            render: (_, s) =>
              s.healthCheck ? (
                <span aria-label="상태 체크 사용" style={{ color: STATE.ok.fg, fontWeight: 600 }}>
                  ✓ 사용
                </span>
              ) : (
                "─"
              ),
          },
          {
            title: "Sync 실패",
            render: (_, s) => {
              const { use, stopped, unresolvedFailures: n } = s.sync;
              if (!use) return "-";
              const red = { color: STATE.error.fg, fontWeight: 600 };
              if (stopped)
                return (
                  <Link to={`/admin/systems/${s.id}?tab=sync`} style={red}>
                    <Tag color="error" variant="outlined" style={{ marginInlineEnd: 6 }}>
                      멈춤
                    </Tag>
                    {n}
                  </Link>
                );
              return n > 0 ? (
                <Link
                  to={`/admin/systems/${s.id}?tab=sync&result=fail`}
                  aria-label={`Sync 실패 ${n}건`}
                  style={red}
                >
                  {n}
                </Link>
              ) : (
                "0"
              );
            },
          },
          {
            title: "수정일시",
            render: (_, s) => (
              <span style={{ color: C.muted }}>{s.updatedAt.slice(0, 19).replace("T", " ")}</span>
            ),
          },
          {
            title: "수정자",
            render: (_, s) => <span style={{ color: C.muted }}>{s.updatedBy}</span>,
          },
        ]}
      />
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        이름을 누르면 System 편집으로 이동합니다
      </Typography.Text>
      {adding && (
        <AddSystemDialog
          taken={new Set((systems.data ?? []).map((s) => s.systemCode))}
          groups={lookups.data?.systemGroups ?? []}
          onClose={() => setAdding(false)}
        />
      )}
    </>
  );
}

function AddSystemDialog({
  taken,
  groups,
  onClose,
}: {
  taken: Set<string>;
  groups: string[];
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [systemGroup, setGroup] = useState("");
  const [systemCode, setCode] = useState("");
  // Once typed, the code no longer follows the name (spec.md → Key 자동 생성).
  const [codeTyped, setCodeTyped] = useState(false);
  const [systemName, setName] = useState("");
  const [scope, setScope] = useState<Scope | null>(null);
  const [description, setDescription] = useState("");
  const [owners, setOwners] = useState<string[]>([]);
  const create = useMutation({
    mutationFn: () =>
      apiFetch<SystemInfo>("/admin/systems", {
        method: "POST",
        body: {
          systemGroup: systemGroup.trim(),
          systemCode,
          systemName,
          scope,
          description: description.trim() || null,
          ownerIds: owners,
        },
      }),
    onSuccess: (s) => {
      qc.invalidateQueries({ queryKey: ["lookups"] }); // a new group joins the list
      navigate(`/admin/systems/${s.id}?tab=inputs`);
    },
  });

  const missing = [
    !systemGroup.trim() && "System Group",
    !systemName.trim() && "System 이름",
    !systemCode.trim() && "System Code",
    !scope && "Scope",
  ].filter((m): m is string => !!m);
  // The name has no letter or digit to build a code from (keyGen → codeFromName).
  const noAutoCode = !codeTyped && systemName.trim() !== "" && systemCode === "";

  return (
    <Modal
      open
      title="새 System"
      onCancel={onClose}
      footer={
        <Space wrap style={{ justifyContent: "flex-end" }}>
          {missing.length > 0 && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {`${missing.join(", ")}${OBJECT_PARTICLE[missing.at(-1)!]} 입력하면 저장할 수 있습니다.`}
            </Typography.Text>
          )}
          <Button onClick={onClose}>취소</Button>
          <Button
            type="primary"
            loading={create.isPending}
            disabled={missing.length > 0}
            onClick={() => create.mutate()}
          >
            저장하고 입력 정의로 →
          </Button>
        </Space>
      }
    >
      <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
        기본 정보를 저장한 뒤, 입력 정의 탭에서 사용자에게 받을 정보를 구성합니다.
      </Typography.Paragraph>
      <Form layout="vertical">
        <Form.Item
          label="System Group"
          htmlFor="sys-group"
          required
          extra="System 목록에서 묶어 볼 이름입니다. Input을 묶는 Group과는 별개입니다."
        >
          <SystemGroupInput
            id="sys-group"
            groups={groups}
            value={systemGroup}
            onChange={setGroup}
            placeholder="기존 Group 선택 또는 새 이름 입력"
          />
        </Form.Item>
        <Form.Item label="System 이름" htmlFor="sys-name" required>
          <Input
            id="sys-name"
            placeholder="예: Regression Manager"
            value={systemName}
            onChange={(e) => {
              setName(e.target.value);
              if (!codeTyped) setCode(codeFromName(e.target.value, taken));
            }}
          />
        </Form.Item>
        <Form.Item
          label={<CodeLabel code={systemCode} />}
          htmlFor="sys-code"
          required
          extra={
            <>
              {noAutoCode && (
                <div style={{ color: STATE.need.fg }}>
                  이름에 영문이 없어 Code를 자동으로 만들 수 없습니다. 직접 입력하세요.
                </div>
              )}
              {CODE_HELP}
            </>
          }
        >
          <Input
            id="sys-code"
            value={systemCode}
            maxLength={30}
            onChange={(e) => {
              setCode(e.target.value);
              setCodeTyped(e.target.value !== "");
            }}
          />
        </Form.Item>
        <Form.Item
          label="사용 단위 · Scope"
          required
          extra="Registration이 생기면 Scope를 바꿀 수 없습니다."
        >
          <ScopeCards value={scope} onChange={setScope} />
        </Form.Item>
        <Form.Item
          label="설명 · 선택"
          htmlFor="sys-desc"
          extra="System 추가 화면의 표에 표시됩니다"
        >
          <Input.TextArea
            id="sys-desc"
            placeholder="어떤 용도로 사용하는 System인지 적어 주세요."
            value={description}
            autoSize={{ minRows: 2 }}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Form.Item>
        <Form.Item
          label="담당자 · Knox ID"
          htmlFor="sys-owners"
          extra="알람·상태 체크 메일을 받습니다 · 입력한 ID 그대로 저장됩니다"
        >
          <OwnerInput id="sys-owners" value={owners} onChange={setOwners} />
        </Form.Item>
      </Form>
    </Modal>
  );
}

// 을/를 after the last missing field (the readings end in a consonant or a vowel).
const OBJECT_PARTICLE: Record<string, string> = {
  "System Group": "을",
  "System 이름": "을",
  "System Code": "를",
  Scope: "를",
};

const CODE_HELP = "영문 대문자로 시작 · 대문자, 숫자, 밑줄만 사용 · 30자 이내";
