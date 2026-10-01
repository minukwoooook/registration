import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Checkbox,
  Form,
  Input,
  Modal,
  Space,
  Spin,
  Switch,
  Table,
  Tag,
  message,
} from "antd";
import { useState } from "react";
import { apiFetch } from "../../api/client";
import { describeRejection } from "../../api/queryRejection";
import type { AdminQuery, SubcatType } from "../../api/types";
import { QueryEditor } from "../../components/QueryEditor";

const KEY = ["admin", "subcat-types"];

// S11 → Sub Category 타입: Block/Label/User Defined and their list queries.
export function SubcatTypesTab() {
  const types = useQuery({
    queryKey: KEY,
    queryFn: () => apiFetch<SubcatType[]>("/admin/subcat-types"),
  });
  const [editing, setEditing] = useState<SubcatType | "new" | null>(null);

  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <Button type="primary" onClick={() => setEditing("new")}>
        타입 추가
      </Button>
      <Table
        rowKey="id"
        loading={types.isPending}
        dataSource={types.data}
        pagination={false}
        columns={[
          { title: "타입 코드", dataIndex: "typeCode" },
          { title: "이름", dataIndex: "typeName" },
          {
            title: "Item 목록",
            render: (_, t) =>
              t.userDefined ? <Tag>직접 입력</Tag> : <Tag color="blue">목록 쿼리</Tag>,
          },
          {
            title: "Revision",
            render: (_, t) => (t.needRevision ? <Tag color="orange">Revision 필요</Tag> : null),
          },
          { title: "사용", render: (_, t) => (t.use ? "사용" : "사용 안 함") },
          {
            title: "",
            render: (_, t) => (
              <Button size="small" aria-label={`${t.typeCode} 수정`} onClick={() => setEditing(t)}>
                수정
              </Button>
            ),
          },
        ]}
      />
      {editing && (
        <SubcatTypeDialog
          type={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </Space>
  );
}

function SubcatTypeDialog({ type, onClose }: { type: SubcatType | null; onClose: () => void }) {
  // An existing listed type: load its SQL before showing the form.
  const query = useQuery({
    queryKey: ["admin", "queries", type?.listQueryId],
    queryFn: () => apiFetch<AdminQuery>(`/admin/queries/${type!.listQueryId}`),
    enabled: type?.listQueryId != null,
  });
  if (type?.listQueryId != null && !query.data) {
    return (
      <Modal open title="Sub Category 타입" footer={null} onCancel={onClose}>
        <Spin />
      </Modal>
    );
  }
  return <SubcatTypeForm type={type} initialSql={query.data?.sqlText ?? ""} onClose={onClose} />;
}

function SubcatTypeForm({
  type,
  initialSql,
  onClose,
}: {
  type: SubcatType | null;
  initialSql: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [typeCode, setTypeCode] = useState(type?.typeCode ?? "");
  const [typeName, setTypeName] = useState(type?.typeName ?? "");
  // User Defined is built in (V006) and can only be renamed; every other type has a list query.
  const userDefined = type?.userDefined ?? false;
  const [needRevision, setNeedRevision] = useState(type?.needRevision ?? false);
  const [use, setUse] = useState(type?.use ?? true);
  const [sql, setSql] = useState(initialSql);
  const [queryErrors, setQueryErrors] = useState<string[] | null>(null);

  const save = useMutation({
    meta: { silent: true },
    mutationFn: async () => {
      if (type && userDefined) {
        await apiFetch(`/admin/subcat-types/${type.id}`, { method: "PATCH", body: { typeName } });
        return;
      }
      let listQueryId: number;
      if (type?.listQueryId != null) {
        await apiFetch(`/admin/queries/${type.listQueryId}`, {
          method: "PATCH",
          body: { sqlText: sql },
        });
        listQueryId = type.listQueryId;
      } else {
        const q = await apiFetch<AdminQuery>("/admin/queries", {
          method: "POST",
          body: { purpose: "SUBCAT_LIST", sqlText: sql },
        });
        listQueryId = q.id;
      }
      const fields = { typeName, listQueryId, needRevision, use };
      if (type) {
        await apiFetch(`/admin/subcat-types/${type.id}`, { method: "PATCH", body: fields });
      } else {
        await apiFetch("/admin/subcat-types", { method: "POST", body: { typeCode, ...fields } });
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
      onClose();
    },
    onError: (e) => {
      const lines = describeRejection(e);
      if (lines) setQueryErrors(lines);
      else message.error(e.message);
    },
  });

  return (
    <Modal
      open
      width={760}
      // The portal iframe has a fixed height: scroll inside the body, keep the footer visible.
      styles={{ body: { maxHeight: "60vh", overflowY: "auto" } }}
      title={type ? "Sub Category 타입 수정" : "Sub Category 타입 추가"}
      okText="저장"
      cancelText="취소"
      onOk={() => save.mutate()}
      okButtonProps={{ loading: save.isPending, disabled: !typeCode.trim() || !typeName.trim() }}
      onCancel={onClose}
    >
      <Form layout="vertical">
        <Form.Item label="타입 코드" htmlFor="subcat-code">
          <Input
            id="subcat-code"
            value={typeCode}
            disabled={type != null}
            onChange={(e) => setTypeCode(e.target.value)}
          />
        </Form.Item>
        <Form.Item label="이름" htmlFor="subcat-name">
          <Input id="subcat-name" value={typeName} onChange={(e) => setTypeName(e.target.value)} />
        </Form.Item>
        {!userDefined && (
          <Space size="large">
            <Checkbox checked={needRevision} onChange={(e) => setNeedRevision(e.target.checked)}>
              Revision 필요
            </Checkbox>
            <Space>
              <Switch checked={use} onChange={setUse} aria-label="사용" />
              사용
            </Space>
          </Space>
        )}
        {!userDefined && (
          <Form.Item label="목록 쿼리" style={{ marginTop: 16 }}>
            <QueryEditor
              purpose="SUBCAT_LIST"
              value={sql}
              onChange={(v) => {
                setSql(v);
                setQueryErrors(null);
              }}
              errors={queryErrors}
            />
          </Form.Item>
        )}
      </Form>
    </Modal>
  );
}
