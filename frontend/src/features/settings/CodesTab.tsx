import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Col, Input, Menu, Row, Space, Switch, Table, Tag, message } from "antd";
import { useState } from "react";
import { apiFetch } from "../../api/client";
import type { Code, CodeGroup } from "../../api/types";

const KEY = ["admin", "codes"];

// S11 → 코드. Groups the program logic depends on (SYSTEM_YN='Y') are read-only here and change
// only through migrations; the server refuses them too (409).
export function CodesTab() {
  const groups = useQuery({ queryKey: KEY, queryFn: () => apiFetch<CodeGroup[]>("/admin/codes") });
  const [selected, setSelected] = useState<string | null>(null);
  const group = groups.data?.find((g) => g.group === selected);

  return (
    <Row gutter={24}>
      <Col flex="240px">
        <Menu
          mode="inline"
          selectedKeys={selected ? [selected] : []}
          onClick={({ key }) => setSelected(key)}
          items={groups.data?.map((g) => ({
            key: g.group,
            label: g.group,
            extra: g.systemYn ? <Tag>시스템</Tag> : null,
          }))}
        />
      </Col>
      <Col flex="auto">
        {!group && <Alert type="info" message="왼쪽에서 코드 그룹을 고르세요" />}
        {group?.systemYn && <ReadOnlyGroup group={group} />}
        {group && !group.systemYn && <EditableGroup key={group.group} group={group} />}
      </Col>
    </Row>
  );
}

function ReadOnlyGroup({ group }: { group: CodeGroup }) {
  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <Tag color="default">시스템 코드 · 읽기 전용 (마이그레이션으로만 변경)</Tag>
      <Table
        rowKey="code"
        size="small"
        pagination={false}
        dataSource={group.codes}
        columns={[
          { title: "코드", dataIndex: "code" },
          { title: "이름", dataIndex: "name" },
          { title: "순서", dataIndex: "sortOrder" },
          { title: "사용", render: (_, c) => (c.use ? "사용" : "사용 안 함") },
        ]}
      />
    </Space>
  );
}

type Row = Code & { rowId: number };

function EditableGroup({ group }: { group: CodeGroup }) {
  const qc = useQueryClient();
  const [rows, setRows] = useState<Row[]>(group.codes.map((c, i) => ({ ...c, rowId: i })));
  const [nextId, setNextId] = useState(group.codes.length);
  const patch = (rowId: number, change: Partial<Code>) =>
    setRows((rs) => rs.map((r) => (r.rowId === rowId ? { ...r, ...change } : r)));

  const save = useMutation({
    mutationFn: () =>
      apiFetch(`/admin/codes/${encodeURIComponent(group.group)}`, {
        method: "PUT",
        body: {
          codes: rows.map((r, i) => ({ code: r.code, name: r.name, sortOrder: i + 1, use: r.use })),
        },
      }),
    onSuccess: () => {
      message.success("저장했습니다");
      qc.invalidateQueries({ queryKey: KEY });
    },
  });

  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <Table
        rowKey="rowId"
        size="small"
        pagination={false}
        dataSource={rows}
        columns={[
          {
            title: "코드",
            render: (_, r) => (
              <Input
                aria-label="코드"
                value={r.code}
                onChange={(e) => patch(r.rowId, { code: e.target.value })}
              />
            ),
          },
          {
            title: "이름",
            render: (_, r) => (
              <Input
                aria-label="이름"
                value={r.name}
                onChange={(e) => patch(r.rowId, { name: e.target.value })}
              />
            ),
          },
          {
            title: "사용",
            render: (_, r) => (
              <Switch
                aria-label="사용"
                checked={r.use}
                onChange={(use) => patch(r.rowId, { use })}
              />
            ),
          },
          {
            title: "",
            render: (_, r) => (
              <Button
                size="small"
                aria-label={`${r.code || "새 코드"} 빼기`}
                onClick={() => setRows((rs) => rs.filter((x) => x.rowId !== r.rowId))}
              >
                빼기
              </Button>
            ),
          },
        ]}
      />
      <Space>
        <Button
          onClick={() => {
            setRows((rs) => [
              ...rs,
              { code: "", name: "", sortOrder: 0, use: true, rowId: nextId },
            ]);
            setNextId((n) => n + 1);
          }}
        >
          코드 추가
        </Button>
        <Button type="primary" loading={save.isPending} onClick={() => save.mutate()}>
          저장
        </Button>
      </Space>
    </Space>
  );
}
