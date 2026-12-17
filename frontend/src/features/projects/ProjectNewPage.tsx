import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { Alert, Button, Card, Form, Input, Select, Space, Spin, Typography } from "antd";
import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router";
import { ApiError, apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { ErpProject, ErpSearch, PlmName, ProjectOut } from "../../api/types";
import { CODE_TOOLTIP, PLACEHOLDER } from "./fieldHints";

type Fields = {
  code: string;
  name: string;
  productType: string | null;
  plmCode: string | null;
  plmName: string | null;
  praDate: string | null;
};
const EMPTY: Fields = {
  code: "",
  name: "",
  productType: null,
  plmCode: null,
  plmName: null,
  praDate: null,
};

// The searched values, in this order; the company table has rows without some of them.
const erpLabel = (e: ErpProject) => [e.plmName, e.plmCode, e.name].filter(Boolean).join(" · ");
const SEARCHED = "PLM Project Name, PLM Project Code, Project NickName";
const IN_USE_MESSAGE = "Another Project already uses this Project Code and NickName";
// One option per ERP row: a code repeats for variants of a Project and the PLM code is unique
// in the company table (ADR-0025). Keying by code left stale rows on screen.
const rowKey = (e: ErpProject, i: number) => e.plmCode ?? `${e.code}#${i}`;

// S3 신규 모드 (/projects/new): pick an ERP Project to fill the form (its PLM values are locked
// unless the row lacks them; NickName and code stay editable), or enter a LOCAL one. All six
// are required, except the two PLM values of a LOCAL one (PLM may not have it yet, P9zzj). The PRA Date starts from the ERP row's and is never locked (ADR-0028). Saving
// opens the hub. `?plmCode=` starts with that ERP row chosen (a link from another system, P9s).
// `?plmName=` opens the Project with that name, or starts with its ERP rows (P9zh).
// A row may already back Projects of ours: they are listed, and saving another is allowed
// (ADR-0048). Opening one keeps what was typed in this history entry for the way back.
type Picked = { key: string; row: ErpProject };
type Draft = { q: string; picked: Picked | null; local: boolean; fields: Fields };

export function ProjectNewPage() {
  // The router keeps the page mounted when only the query changes (the menu, another link).
  return <NewProject key={useLocation().search} />;
}

function NewProject() {
  const navigate = useNavigate();
  const location = useLocation();
  const draft = (location.state as { draft?: Draft } | null)?.draft;
  const [params] = useSearchParams();
  const linkedPlmCode = params.get("plmCode");
  // plmCode wins; an empty name is no link.
  const linkedPlmName = linkedPlmCode ? null : params.get("plmName")?.trim() || null;
  const lookups = useLookups();
  const [q, setQ] = useState(draft?.q ?? "");
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Picked | null>(draft?.picked ?? null);
  const [local, setLocal] = useState(draft?.local ?? false);
  const [fields, setFields] = useState<Fields>(draft?.fields ?? EMPTY);
  const [inUse, setInUse] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A kept draft wins over the link's row or name.
  const [seeded, setSeeded] = useState(!!draft);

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
  const named = useQuery({
    queryKey: ["projects", "by-plm-name", linkedPlmName],
    queryFn: () =>
      apiFetch<PlmName>(`/projects/by-plm-name?name=${encodeURIComponent(linkedPlmName!)}`),
    enabled: !!linkedPlmName,
    retry: false,
  });
  const namedIds = named.data?.projectIds ?? [];
  const namedRows = named.data?.erpRows ?? [];
  const items = found.data?.items ?? [];
  const total = found.data?.total ?? 0;
  // The rows with exactly the linked name lead until the PM searches for something else.
  const exact = namedIds.length === 0 && q === linkedPlmName ? namedRows : [];
  const shown = [...exact, ...items.filter((e) => !exact.some((x) => x.plmCode === e.plmCode))];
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
      setInUse(f ? (f.detail ?? "") : null);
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
      praDate: e.praDate ?? null,
    });
  };
  const choose = (key: string) => {
    const e = shown.find((x, i) => rowKey(x, i) === key);
    if (e) pick(key, e);
  };
  // The linked row is chosen once; whatever the PM picks or types afterwards wins.
  if (linked.data && !seeded) {
    setSeeded(true);
    pick(rowKey(linked.data, 0), linked.data);
  }
  // A name with no Project of ours: its one ERP row is chosen, else the list opens searching for
  // it (a single Select shows search text only while open). The Select is already mounted by
  // then: on mount it reports itself closed and would clear the search through onSearch.
  if ((named.data || named.isError) && !seeded && namedIds.length === 0) {
    setSeeded(true);
    if (namedRows.length === 1) pick(rowKey(namedRows[0], 0), namedRows[0]);
    else {
      setQ(linkedPlmName!);
      setOpen(true);
    }
  }
  const enterLocal = (code = "") => {
    setOpen(false);
    setLocal(true);
    setPicked(null);
    setFields({ ...EMPTY, code });
    setInUse(null);
  };
  const registered = local ? [] : (picked?.row.registeredProjects ?? []);
  // Replace this entry with the draft first, then go: the way back finds it.
  const openKept = async (e: React.MouseEvent, id: number) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const kept: Draft = { q, picked, local, fields };
    await navigate(location, { replace: true, state: { draft: kept } });
    await navigate(`/projects/${id}`);
  };
  const editing = local || picked != null;
  // An ERP value is locked where the chosen row has one.
  const locked = (k: "productType" | "plmName" | "plmCode") => !local && !!picked?.row[k];
  const plmRequired = !local;
  const complete = Object.entries(fields).every(
    ([k, v]) => !!v?.trim() || (!plmRequired && (k === "plmCode" || k === "plmName")),
  );

  // Replaced, so going back does not land on the link again.
  if (namedIds.length === 1) return <Navigate to={`/projects/${namedIds[0]}`} replace />;
  if (namedIds.length > 1) {
    const list = new URLSearchParams({ q: linkedPlmName!, status: "all" });
    return <Navigate to={`/overview?${list}`} replace />;
  }

  return (
    <Space orientation="vertical" size="large" style={{ width: "100%", maxWidth: 720 }}>
      <Typography.Title level={4} style={{ margin: 0 }}>
        Add Project
      </Typography.Title>
      <Card size="small">
        <Form layout="vertical">
          <Form.Item label="Search PLM Projects" htmlFor="erp-search">
            <Select
              id="erp-search"
              showSearch
              filterOption={false}
              placeholder={`Search by ${SEARCHED}`}
              disabled={named.isLoading}
              loading={named.isLoading}
              value={picked?.key}
              open={open}
              onOpenChange={setOpen}
              searchValue={q}
              onSearch={setQ}
              onChange={choose}
              notFoundContent={
                found.isFetching ? (
                  <Spin size="small" />
                ) : (
                  <Space>
                    <span>No matching PLM Project</span>
                    <Button size="small" onClick={() => enterLocal(q.trim())}>
                      Enter manually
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
                      Showing {items.length} of {total} · Type a name or code to narrow
                    </Typography.Text>
                  )}
                </>
              )}
              options={[
                // The linked row may not be among the listed ones.
                ...(picked && !shown.some((e, i) => rowKey(e, i) === picked.key)
                  ? [
                      {
                        value: picked.key,
                        label: erpLabel(picked.row),
                        title: erpLabel(picked.row),
                      },
                    ]
                  : []),
                ...shown.map((e, i) => ({
                  value: rowKey(e, i),
                  label: erpLabel(e),
                  title: erpLabel(e),
                })),
              ]}
            />
          </Form.Item>
          <Button
            type="link"
            style={{ padding: 0 }}
            disabled={named.isLoading}
            onClick={() => enterLocal()}
          >
            Not in PLM · Enter manually
          </Button>
        </Form>
      </Card>
      {(linked.isError || (named.data && namedRows.length === 0)) && (
        <Alert type="warning" showIcon message="Not found in PLM" />
      )}
      {registered.length > 0 && (
        <Alert
          type="info"
          showIcon
          title={`This PLM Project is already used by ${registered.length} Project${
            registered.length > 1 ? "s" : ""
          }`}
          description={
            <>
              <ul style={{ margin: "4px 0", paddingLeft: 18 }}>
                {registered.map((p) => (
                  <li key={p.id}>
                    <span>{[picked!.row.plmCode, p.code, p.name].join(" · ")}</span>{" "}
                    <Link to={`/projects/${p.id}`} onClick={(e) => void openKept(e, p.id)}>
                      Open
                    </Link>
                  </li>
                ))}
              </ul>
              You can still add it with a different Project Code or NickName.
            </>
          }
        />
      )}
      {editing && (
        <Card
          size="small"
          title={
            local
              ? "Manual entry (LOCAL)"
              : "PLM values (you can change Project NickName, Project Code and PRA Date)"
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
            <Form.Item label="PLM Project Name" htmlFor="p-plm-name" required={plmRequired}>
              <Input
                id="p-plm-name"
                placeholder={PLACEHOLDER.plmName}
                value={fields.plmName ?? ""}
                disabled={locked("plmName")}
                onChange={(e) => set({ plmName: e.target.value || null })}
              />
            </Form.Item>
            <Form.Item label="PLM Project Code" htmlFor="p-plm-code" required={plmRequired}>
              <Input
                id="p-plm-code"
                placeholder={PLACEHOLDER.plmCode}
                value={fields.plmCode ?? ""}
                disabled={locked("plmCode")}
                onChange={(e) => set({ plmCode: e.target.value || null })}
              />
            </Form.Item>
            <Form.Item label="Project NickName" htmlFor="p-name" required>
              <Input
                id="p-name"
                placeholder={PLACEHOLDER.name}
                value={fields.name}
                onChange={(e) => set({ name: e.target.value })}
              />
            </Form.Item>
            <Form.Item label="Project Code" htmlFor="p-code" required tooltip={CODE_TOOLTIP}>
              <Input
                id="p-code"
                placeholder={PLACEHOLDER.code}
                value={fields.code}
                onChange={(e) => set({ code: e.target.value })}
              />
            </Form.Item>
            <Form.Item
              label="PRA Date"
              htmlFor="p-pra-date"
              required
              extra="Default end of the support period"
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
              message={IN_USE_MESSAGE}
              description={<Link to={`/projects/${inUse}`}>Open that Project</Link>}
            />
          )}
          {error && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={error} />}
          <Button
            type="primary"
            loading={save.isPending}
            disabled={!complete}
            onClick={() => {
              setError(null);
              save.mutate();
            }}
          >
            Save
          </Button>
        </Card>
      )}
    </Space>
  );
}
