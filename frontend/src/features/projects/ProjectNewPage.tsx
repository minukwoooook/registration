import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { Alert, Button, Card, Form, Input, Select, Space, Spin, Typography } from "antd";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError, apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { ErpProject, ErpSearch, ProjectOut } from "../../api/types";
import { StepIndicator } from "../../components/StepIndicator";

type Fields = {
  code: string;
  name: string;
  productType: string | null;
  plmCode: string | null;
  plmName: string | null;
  boiCode: string | null;
};
const EMPTY: Fields = {
  code: "",
  name: "",
  productType: null,
  plmCode: null,
  plmName: null,
  boiCode: null,
};

// The company table has Projects without a name; the PLM code shows why a PLM search matched.
const erpLabel = (e: ErpProject) =>
  [e.code, e.name ?? "(이름 없음)", e.plmCode].filter(Boolean).join(" · ");
// One option per ERP row: a code repeats for variants of a Project and the PLM code is unique
// (ADR-0025). Keying by code left stale rows on screen.
const rowKey = (e: ErpProject, i: number) => e.plmCode ?? `${e.code}#${i}`;

// S3 신규 모드 (/projects/new): pick an ERP Project to fill the form (values stay editable),
// or enter a LOCAL one. Saving opens the hub.
export function ProjectNewPage() {
  const navigate = useNavigate();
  const lookups = useLookups();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<{ key: string; row: ErpProject } | null>(null);
  const [local, setLocal] = useState(false);
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [inUse, setInUse] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Empty q lists the first ERP Projects, so the box shows something before typing.
  const found = useQuery({
    queryKey: ["erp", "projects", q],
    queryFn: () => apiFetch<ErpSearch>(`/erp/projects?q=${encodeURIComponent(q)}`),
    placeholderData: keepPreviousData,
  });
  const items = found.data?.items ?? [];
  const total = found.data?.total ?? 0;
  const set = (patch: Partial<Fields>) => setFields((f) => ({ ...f, ...patch }));

  const save = useMutation({
    meta: { silent: true },
    mutationFn: () =>
      apiFetch<ProjectOut>("/projects", {
        method: "POST",
        body: { ...fields, source: local ? "LOCAL" : "ERP" },
      }),
    onSuccess: (p) => navigate(`/projects/${p.id}`),
    onError: (e) => {
      const f = e instanceof ApiError ? e.fields.find((x) => x.reason === "IN_USE") : undefined;
      setInUse(f?.detail ?? null);
      if (!f) setError(e.message);
    },
  });

  const choose = (key: string) => {
    const e = items.find((x, i) => rowKey(x, i) === key) ?? null;
    setPicked(e && { key, row: e });
    setLocal(false);
    setInUse(null);
    if (e) {
      setFields({
        code: e.code,
        name: e.name ?? "",
        productType: e.productType,
        plmCode: e.plmCode,
        plmName: e.plmName,
        boiCode: e.boiCode,
      });
    }
  };
  const enterLocal = (code = "") => {
    setOpen(false);
    setLocal(true);
    setPicked(null);
    setFields({ ...EMPTY, code });
    setInUse(null);
  };
  const alreadyRegistered = !local && picked?.row.registeredProjectId != null;
  const editing = local || picked != null;

  return (
    <Space orientation="vertical" size="large" style={{ width: "100%", maxWidth: 720 }}>
      <StepIndicator project={false} revision={false} system={false} />
      <Typography.Title level={4} style={{ margin: 0 }}>
        Project 추가
      </Typography.Title>
      <Card size="small">
        <Form layout="vertical">
          <Form.Item label="전사 Project 검색" htmlFor="erp-search">
            <Select
              id="erp-search"
              showSearch
              filterOption={false}
              placeholder="코드, 이름, PLM 코드로 검색"
              value={picked?.key}
              open={open}
              onOpenChange={setOpen}
              onSearch={setQ}
              onChange={choose}
              notFoundContent={
                found.isFetching ? (
                  <Spin size="small" />
                ) : (
                  <Space>
                    <span>맞는 전사 Project가 없습니다</span>
                    <Button size="small" onClick={() => enterLocal(q.trim())}>
                      직접 입력
                    </Button>
                  </Space>
                )
              }
              popupRender={(menu) => (
                <>
                  {menu}
                  {total > items.length && (
                    <Typography.Text
                      type="secondary"
                      style={{ display: "block", padding: "4px 12px", fontSize: 12 }}
                    >
                      전체 {total}개 중 {items.length}개 표시 · 코드, 이름, PLM 코드를 입력해
                      좁히세요
                    </Typography.Text>
                  )}
                </>
              )}
              options={items.map((e, i) => ({
                value: rowKey(e, i),
                label: erpLabel(e),
                title: erpLabel(e),
              }))}
            />
          </Form.Item>
          <Button type="link" style={{ padding: 0 }} onClick={() => enterLocal()}>
            전사 목록에 없음 · 직접 입력
          </Button>
        </Form>
      </Card>
      {alreadyRegistered && (
        <Alert
          type="info"
          showIcon
          message="이 전사 Project는 이미 등록되어 있습니다"
          description={
            <Link to={`/projects/${picked!.row.registeredProjectId}`}>
              이미 등록된 Project 열기
            </Link>
          }
        />
      )}
      {editing && (
        <Card size="small" title={local ? "직접 입력 (LOCAL)" : "전사 값 (고칠 수 있음)"}>
          <Form layout="vertical">
            <Form.Item label="Product Type" htmlFor="p-ptype">
              <Select
                id="p-ptype"
                allowClear
                value={fields.productType ?? undefined}
                onChange={(v) => set({ productType: v ?? null })}
                options={(lookups.data?.productTypes ?? []).map((t) => ({
                  value: t.code,
                  label: t.name,
                }))}
              />
            </Form.Item>
            <Form.Item label="Project Code" htmlFor="p-code" required>
              <Input
                id="p-code"
                value={fields.code}
                disabled={!local}
                onChange={(e) => set({ code: e.target.value })}
              />
            </Form.Item>
            <Form.Item label="Project 이름" htmlFor="p-name" required>
              <Input
                id="p-name"
                value={fields.name}
                onChange={(e) => set({ name: e.target.value })}
              />
            </Form.Item>
            <Form.Item label="PLM 코드" htmlFor="p-plm-code">
              <Input
                id="p-plm-code"
                value={fields.plmCode ?? ""}
                onChange={(e) => set({ plmCode: e.target.value || null })}
              />
            </Form.Item>
            <Form.Item label="PLM 이름" htmlFor="p-plm-name">
              <Input
                id="p-plm-name"
                value={fields.plmName ?? ""}
                onChange={(e) => set({ plmName: e.target.value || null })}
              />
            </Form.Item>
            <Form.Item label="BOI 코드" htmlFor="p-boi">
              <Input
                id="p-boi"
                value={fields.boiCode ?? ""}
                onChange={(e) => set({ boiCode: e.target.value || null })}
              />
            </Form.Item>
          </Form>
          {inUse && (
            <Alert
              type="error"
              showIcon
              style={{ marginBottom: 12 }}
              message="이미 다른 Project가 쓰는 코드입니다"
              description={<Link to={`/projects/${inUse}`}>그 Project 열기</Link>}
            />
          )}
          {error && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={error} />}
          <Button
            type="primary"
            loading={save.isPending}
            disabled={alreadyRegistered || !fields.code.trim() || !fields.name.trim()}
            onClick={() => {
              setError(null);
              save.mutate();
            }}
          >
            저장
          </Button>
        </Card>
      )}
    </Space>
  );
}
