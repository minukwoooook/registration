import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Form, Input, Modal, Radio, Space, Table, Tag, Typography } from "antd";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { Scope, SystemDefaultPtypes, SystemInfo } from "../../api/types";
import { AdminToolbar } from "../../app/AdminLayout";
import { C, STATE } from "../../app/theme";
import { codeFromName } from "./keyGen";
import { OwnerInput } from "./OwnerInput";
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
          + System
        </Button>
      </AdminToolbar>
      <Table
        className="reg-table-compact"
        rowKey="id"
        loading={systems.isPending}
        dataSource={shown}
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
              <Link to={`/admin/systems/${s.id}`} style={{ fontWeight: 600, color: C.text }}>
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
            render: (_, s) => (
              <Space size={6}>
                {s.latestVersionNo != null ? (
                  `v${s.latestVersionNo}`
                ) : (
                  <span style={pill({ border: `1px dashed ${C.primaryDashed}`, color: C.primary })}>
                    미발행
                  </span>
                )}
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

  return (
    <Modal
      open
      title="System 추가"
      okText="저장"
      cancelText="취소"
      onOk={() => create.mutate()}
      okButtonProps={{
        loading: create.isPending,
        disabled: !systemGroup.trim() || !systemCode.trim() || !systemName.trim() || !scope,
      }}
      onCancel={onClose}
    >
      <Form layout="vertical">
        <Form.Item label="System Group" htmlFor="sys-group" required>
          <SystemGroupInput
            id="sys-group"
            groups={groups}
            value={systemGroup}
            onChange={setGroup}
          />
        </Form.Item>
        <Form.Item label="이름" htmlFor="sys-name" required>
          <Input
            id="sys-name"
            value={systemName}
            onChange={(e) => {
              setName(e.target.value);
              if (!codeTyped) setCode(codeFromName(e.target.value, taken));
            }}
          />
        </Form.Item>
        <Form.Item
          label="System Code"
          htmlFor="sys-code"
          extra={`담당자가 View에서 SYSTEM_CODE = '${systemCode || "<code>"}'로 이 System의 등록을 조회할 때 쓰는 이름입니다. 만든 뒤에는 바꿀 수 없습니다.`}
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
          label="Scope"
          required
          extra="추가 단위입니다. Registration이 생기면 바꿀 수 없습니다"
        >
          <Radio.Group value={scope} onChange={(e) => setScope(e.target.value)}>
            <Radio value="P">Project (P)</Radio>
            <Radio value="PR">Project · Revision (PR)</Radio>
          </Radio.Group>
        </Form.Item>
        <Form.Item label="설명" htmlFor="sys-desc" extra="System 추가 화면의 표에 표시됩니다">
          <Input.TextArea
            id="sys-desc"
            value={description}
            autoSize={{ minRows: 2 }}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Form.Item>
        <Form.Item
          label="담당자(Knox ID)"
          htmlFor="sys-owners"
          extra="알람·상태 체크 메일을 받습니다 · 입력한 ID 그대로 저장됩니다"
        >
          <OwnerInput id="sys-owners" value={owners} onChange={setOwners} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
