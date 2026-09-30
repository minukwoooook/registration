import { useMutation, useQuery } from "@tanstack/react-query";
import { Button, Form, Input, Modal, Radio, Space, Table, Tag, Typography } from "antd";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { apiFetch } from "../../api/client";
import type { Scope, SystemInfo } from "../../api/types";

// S7 System 목록 (/admin/systems). Registration counts, default Product Types and Health Check
// columns arrive with their stages (P4, P7, P8).
export function SystemListPage() {
  const systems = useQuery({
    queryKey: ["admin", "systems"],
    queryFn: () => apiFetch<SystemInfo[]>("/admin/systems"),
  });
  const [adding, setAdding] = useState(false);

  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <Button type="primary" onClick={() => setAdding(true)}>
        System 추가
      </Button>
      <Table
        rowKey="id"
        loading={systems.isPending}
        dataSource={systems.data}
        pagination={false}
        columns={[
          {
            title: "System",
            render: (_, s) => <Link to={`/admin/systems/${s.id}`}>{s.systemName}</Link>,
          },
          { title: "Code", dataIndex: "systemCode" },
          { title: "Scope", dataIndex: "scope" },
          { title: "담당", render: (_, s) => s.owners.map((o) => o.name).join(", ") },
          {
            title: "버전",
            render: (_, s) => (
              <Space size={4}>
                {s.latestVersionNo != null ? `v${s.latestVersionNo}` : <Tag>미발행</Tag>}
                {s.draftVersionId != null && <Tag color="gold">Draft</Tag>}
              </Space>
            ),
          },
          { title: "상태", render: (_, s) => (s.use ? "사용" : <Tag color="red">사용 중지</Tag>) },
          {
            title: "수정",
            render: (_, s) => (
              <Typography.Text type="secondary">
                {s.updatedBy} · {s.updatedAt.slice(0, 10)}
              </Typography.Text>
            ),
          },
        ]}
      />
      {adding && <AddSystemDialog onClose={() => setAdding(false)} />}
    </Space>
  );
}

function AddSystemDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const [systemCode, setCode] = useState("");
  const [systemName, setName] = useState("");
  const [scope, setScope] = useState<Scope | null>(null);
  const create = useMutation({
    mutationFn: () =>
      apiFetch<SystemInfo>("/admin/systems", {
        method: "POST",
        body: { systemCode, systemName, scope },
      }),
    onSuccess: (s) => navigate(`/admin/systems/${s.id}?tab=inputs`),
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
        disabled: !systemCode.trim() || !systemName.trim() || !scope,
      }}
      onCancel={onClose}
    >
      <Form layout="vertical">
        <Form.Item label="System Code" htmlFor="sys-code" extra="만든 뒤에는 바꿀 수 없습니다">
          <Input
            id="sys-code"
            value={systemCode}
            maxLength={30}
            onChange={(e) => setCode(e.target.value)}
          />
        </Form.Item>
        <Form.Item label="이름" htmlFor="sys-name">
          <Input id="sys-name" value={systemName} onChange={(e) => setName(e.target.value)} />
        </Form.Item>
        <Form.Item label="Scope" extra="등록 단위입니다. Registration이 생기면 바꿀 수 없습니다">
          <Radio.Group value={scope} onChange={(e) => setScope(e.target.value)}>
            <Radio value="P">Project (P)</Radio>
            <Radio value="PR">Project · Revision (PR)</Radio>
          </Radio.Group>
        </Form.Item>
      </Form>
    </Modal>
  );
}
