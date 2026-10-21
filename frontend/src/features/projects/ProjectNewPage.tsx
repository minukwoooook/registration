import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { Alert, Button, Card, Form, Input, Select, Space, Spin, Typography } from "antd";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ApiError, apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { ErpProject, ErpSearch, ProjectOut } from "../../api/types";

type Fields = {
  code: string;
  name: string;
  productType: string | null;
  plmCode: string | null;
  plmName: string | null;
  plmProjectCode: string | null;
  praDate: string | null;
};
const EMPTY: Fields = {
  code: "",
  name: "",
  productType: null,
  plmCode: null,
  plmName: null,
  plmProjectCode: null,
  praDate: null,
};

// The searched values, in this order; the company table has rows without some of them.
const erpLabel = (e: ErpProject) =>
  [e.plmName, e.plmProjectCode, e.name, e.plmCode].filter(Boolean).join(" · ");
const SEARCHED =
  "PLM Project Name, PLM Project Code, Project NickName, PLM Functional Project Code";
const IN_USE_MESSAGE: Record<string, string> = {
  code: "이미 다른 Project가 쓰는 Project Code입니다",
  plmCode: "이미 등록된 PLM Functional Project Code입니다",
};
// One option per ERP row: a code repeats for variants of a Project and the PLM code is unique
// (ADR-0025). Keying by code left stale rows on screen.
const rowKey = (e: ErpProject, i: number) => e.plmCode ?? `${e.code}#${i}`;

// S3 신규 모드 (/projects/new): pick an ERP Project to fill the form (its PLM values are locked
// unless the row lacks them; NickName and code stay editable), or enter a LOCAL one. All seven
// are required. The PRA Date starts from the ERP row's and is never locked (ADR-0028). Saving
// opens the hub. `?plmCode=` starts with that ERP row chosen (a link from another system, P9s).
export function ProjectNewPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const linkedPlmCode = params.get("plmCode");
  const lookups = useLookups();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<{ key: string; row: ErpProject } | null>(null);
  const [local, setLocal] = useState(false);
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [inUse, setInUse] = useState<{ field: string; id: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [seeded, setSeeded] = useState(false);

  // Empty q lists the first ERP Projects, so the box shows something before typing.
  const found = useQuery({
    queryKey: ["erp", "projects", q],
    queryFn: () => apiFetch<ErpSearch>(`/erp/projects?q=${encodeURIComponent(q)}`),
    placeholderData: keepPreviousData,
  });
  const linked = useQuery({
    queryKey: ["erp", "by-plm-code", linkedPlmCode],
    queryFn: () =>
      apiFetch<ErpProject>(`/erp/projects/by-plm-code/${encodeURIComponent(linkedPlmCode!)}`),
    enabled: !!linkedPlmCode,
    retry: false,
    meta: { silent: true },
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
      setInUse(f ? { field: f.field ?? "code", id: f.detail ?? "" } : null);
      if (!f) setError(e.message);
    },
  });

  const pick = (key: string, e: ErpProject) => {
    setPicked({ key, row: e });
    setLocal(false);
    setInUse(null);
    setFields({
      code: e.code,
      name: e.name ?? "",
      productType: e.productType,
      plmCode: e.plmCode,
      plmName: e.plmName,
      plmProjectCode: e.plmProjectCode,
      praDate: e.praDate ?? null,
    });
  };
  const choose = (key: string) => {
    const e = items.find((x, i) => rowKey(x, i) === key);
    if (e) pick(key, e);
  };
  // The linked row is chosen once; whatever the PM picks or types afterwards wins.
  if (linked.data && !seeded) {
    setSeeded(true);
    pick(rowKey(linked.data, 0), linked.data);
  }
  const enterLocal = (code = "") => {
    setOpen(false);
    setLocal(true);
    setPicked(null);
    setFields({ ...EMPTY, code });
    setInUse(null);
  };
  const alreadyRegistered = !local && picked?.row.registeredProjectId != null;
  const editing = local || picked != null;
  // An ERP value is locked where the chosen row has one.
  const locked = (k: "productType" | "plmName" | "plmProjectCode" | "plmCode") =>
    !local && !!picked?.row[k];
  const complete = Object.values(fields).every((v) => !!v?.trim());

  return (
    <Space orientation="vertical" size="large" style={{ width: "100%", maxWidth: 720 }}>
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
              placeholder={`${SEARCHED}로 검색`}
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
                      전체 {total}개 중 {items.length}개 표시 · {SEARCHED}를 입력해 좁히세요
                    </Typography.Text>
                  )}
                </>
              )}
              options={[
                // The linked row may not be among the listed ones.
                ...(picked && !items.some((e, i) => rowKey(e, i) === picked.key)
                  ? [
                      {
                        value: picked.key,
                        label: erpLabel(picked.row),
                        title: erpLabel(picked.row),
                      },
                    ]
                  : []),
                ...items.map((e, i) => ({
                  value: rowKey(e, i),
                  label: erpLabel(e),
                  title: erpLabel(e),
                })),
              ]}
            />
          </Form.Item>
          <Button type="link" style={{ padding: 0 }} onClick={() => enterLocal()}>
            전사 목록에 없음 · 직접 입력
          </Button>
        </Form>
      </Card>
      {linked.isError && <Alert type="warning" showIcon message="전사에서 찾을 수 없습니다" />}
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
        <Card
          size="small"
          title={
            local
              ? "직접 입력 (LOCAL)"
              : "전사 값 (Project NickName, Project Code, PRA Date는 고칠 수 있음)"
          }
        >
          <Form layout="vertical">
            <Form.Item label="Product Type" htmlFor="p-ptype" required>
              <Select
                id="p-ptype"
                allowClear
                disabled={locked("productType")}
                value={fields.productType ?? undefined}
                onChange={(v) => set({ productType: v ?? null })}
                options={(lookups.data?.productTypes ?? []).map((t) => ({
                  value: t.code,
                  label: t.name,
                }))}
              />
            </Form.Item>
            <Form.Item label="PLM Project Name" htmlFor="p-plm-name" required>
              <Input
                id="p-plm-name"
                value={fields.plmName ?? ""}
                disabled={locked("plmName")}
                onChange={(e) => set({ plmName: e.target.value || null })}
              />
            </Form.Item>
            <Form.Item label="PLM Project Code" htmlFor="p-plm-project-code" required>
              <Input
                id="p-plm-project-code"
                value={fields.plmProjectCode ?? ""}
                disabled={locked("plmProjectCode")}
                onChange={(e) => set({ plmProjectCode: e.target.value || null })}
              />
            </Form.Item>
            <Form.Item label="Project NickName" htmlFor="p-name" required>
              <Input
                id="p-name"
                value={fields.name}
                onChange={(e) => set({ name: e.target.value })}
              />
            </Form.Item>
            <Form.Item label="Project Code" htmlFor="p-code" required>
              <Input
                id="p-code"
                value={fields.code}
                onChange={(e) => set({ code: e.target.value })}
              />
            </Form.Item>
            <Form.Item label="PLM Functional Project Code" htmlFor="p-plm-code" required>
              <Input
                id="p-plm-code"
                value={fields.plmCode ?? ""}
                disabled={locked("plmCode")}
                onChange={(e) => set({ plmCode: e.target.value || null })}
              />
            </Form.Item>
            <Form.Item
              label="PRA Date"
              htmlFor="p-pra-date"
              required
              extra="지원 기간의 기본 종료일입니다"
            >
              <Input
                id="p-pra-date"
                type="date"
                style={{ width: 180 }}
                value={fields.praDate ?? ""}
                onChange={(e) => set({ praDate: e.target.value || null })}
              />
            </Form.Item>
          </Form>
          {inUse && (
            <Alert
              type="error"
              showIcon
              style={{ marginBottom: 12 }}
              message={IN_USE_MESSAGE[inUse.field] ?? IN_USE_MESSAGE.code}
              description={<Link to={`/projects/${inUse.id}`}>그 Project 열기</Link>}
            />
          )}
          {error && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={error} />}
          <Button
            type="primary"
            loading={save.isPending}
            disabled={alreadyRegistered || !complete}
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
