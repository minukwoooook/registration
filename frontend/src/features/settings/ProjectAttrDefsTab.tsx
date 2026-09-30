import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Form, Input, InputNumber, Modal, Popconfirm, Space, Switch, Table } from "antd";
import { useState } from "react";
import { apiFetch } from "../../api/client";
import type { ProjectAttrDef } from "../../api/types";

const KEY = ["admin", "project-attr-defs"];
const path = (key: string) => `/admin/project-attr-defs/${encodeURIComponent(key)}`;

// S11 → Project 확장 속성: extra metadata fields shown on the Project card (values from P3).
export function ProjectAttrDefsTab() {
  const qc = useQueryClient();
  const defs = useQuery({
    queryKey: KEY,
    queryFn: () => apiFetch<ProjectAttrDef[]>("/admin/project-attr-defs"),
  });
  const [editing, setEditing] = useState<ProjectAttrDef | "new" | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: KEY });

  const toggle = useMutation({
    mutationFn: (d: ProjectAttrDef) =>
      apiFetch(path(d.attrKey), { method: "PATCH", body: { use: !d.use } }),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (key: string) => apiFetch(path(key), { method: "DELETE" }),
    onSuccess: refresh,
  });

  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <Button type="primary" onClick={() => setEditing("new")}>
        속성 추가
      </Button>
      <Table
        rowKey="attrKey"
        loading={defs.isPending}
        dataSource={defs.data}
        pagination={false}
        columns={[
          { title: "속성 키", dataIndex: "attrKey" },
          { title: "라벨", dataIndex: "label" },
          { title: "순서", dataIndex: "sortOrder" },
          {
            title: "사용",
            render: (_, d) => (
              <Switch
                checked={d.use}
                aria-label={`${d.attrKey} 사용`}
                onChange={() => toggle.mutate(d)}
              />
            ),
          },
          {
            title: "",
            render: (_, d) => (
              <Space>
                <Button size="small" aria-label={`${d.attrKey} 수정`} onClick={() => setEditing(d)}>
                  수정
                </Button>
                <Popconfirm
                  title="이 속성을 삭제할까요?"
                  okText="삭제"
                  cancelText="취소"
                  onConfirm={() => remove.mutate(d.attrKey)}
                >
                  <Button size="small" danger aria-label={`${d.attrKey} 삭제`}>
                    삭제
                  </Button>
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />
      {editing && (
        <AttrDefDialog
          def={editing === "new" ? null : editing}
          onDone={() => {
            setEditing(null);
            refresh();
          }}
          onCancel={() => setEditing(null)}
        />
      )}
    </Space>
  );
}

function AttrDefDialog({
  def,
  onDone,
  onCancel,
}: {
  def: ProjectAttrDef | null;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [attrKey, setAttrKey] = useState(def?.attrKey ?? "");
  const [label, setLabel] = useState(def?.label ?? "");
  const [sortOrder, setSortOrder] = useState(def?.sortOrder ?? 0);
  const save = useMutation({
    mutationFn: () => {
      const fields = { label, sortOrder, use: def?.use ?? true };
      return def
        ? apiFetch(path(def.attrKey), { method: "PATCH", body: fields })
        : apiFetch("/admin/project-attr-defs", { method: "POST", body: { attrKey, ...fields } });
    },
    onSuccess: onDone,
  });

  return (
    <Modal
      open
      title={def ? "확장 속성 수정" : "확장 속성 추가"}
      okText="저장"
      cancelText="취소"
      onOk={() => save.mutate()}
      okButtonProps={{ loading: save.isPending, disabled: !attrKey.trim() || !label.trim() }}
      onCancel={onCancel}
    >
      <Form layout="vertical">
        <Form.Item label="속성 키" htmlFor="attr-key">
          <Input
            id="attr-key"
            value={attrKey}
            maxLength={30}
            disabled={def != null}
            onChange={(e) => setAttrKey(e.target.value)}
          />
        </Form.Item>
        <Form.Item label="라벨" htmlFor="attr-label">
          <Input id="attr-label" value={label} onChange={(e) => setLabel(e.target.value)} />
        </Form.Item>
        <Form.Item label="순서" htmlFor="attr-sort">
          <InputNumber id="attr-sort" value={sortOrder} onChange={(v) => setSortOrder(v ?? 0)} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
