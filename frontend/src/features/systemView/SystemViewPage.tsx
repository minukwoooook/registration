import { useQuery } from "@tanstack/react-query";
import {
  Button,
  Checkbox,
  Segmented,
  Select,
  Space,
  Spin,
  Table,
  Tabs,
  Tag,
  Typography,
} from "antd";
import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { TableOutlined } from "@ant-design/icons";
import { ParentLink } from "../../components/ParentLink";
import { apiFetch } from "../../api/client";
import type {
  Compare,
  CompareCell,
  CompareRow,
  ListColumn,
  ListRow,
  RegistrationList,
} from "../../api/types";
import { overviewUrl } from "../../app/overviewReturn";
import { isEmbedded } from "../../app/session";
import { C, TITLE } from "../../app/theme";
import { SourceBadge } from "../../components/SourceBadge";
import { StatusBadge } from "../../components/StatusBadge";
import { STATUS_TEXT } from "../../components/statusText";

// S12 System 기준 화면 (/systems/:sid?tab=list|compare&regs=&base=; spec.md → 4-1, canvas F6·F7).
// Filters, the picked Registrations and the base live in the URL; the picked columns in the
// browser.

const yy = (d: string) => d.slice(2);

function period(r: ListRow) {
  const end = r.supportEnd ? yy(r.supportEnd) : "PRA not set";
  const start = r.supportStart ? `${yy(r.supportStart)} ` : "";
  return `${start}~ ${end}${r.supportEndDefault ? " (PRA)" : ""}`;
}

const regLabel = (r: { projectDisplayName: string; revisionName?: string | null }) =>
  r.revisionName ? `${r.projectDisplayName} / ${r.revisionName}` : r.projectDisplayName;

const columnsKey = (sid: number) => `reg:s12-columns:${sid}`;

function loadColumns(sid: number): string[] | null {
  try {
    const saved = localStorage.getItem(columnsKey(sid));
    return saved ? (JSON.parse(saved) as string[]) : null;
  } catch {
    return null;
  }
}

function saveColumns(sid: number, keys: string[]) {
  try {
    localStorage.setItem(columnsKey(sid), JSON.stringify(keys));
  } catch {
    // storage blocked: the pick lasts for this visit only
  }
}

function Pick({ on, children, ...rest }: { on: boolean; children: string; onClick: () => void }) {
  return (
    <button
      type="button"
      {...rest}
      style={{
        display: "inline-flex",
        alignItems: "center",
        height: 28,
        padding: "0 10px",
        borderRadius: 14,
        fontSize: 12,
        cursor: "pointer",
        fontFamily: "inherit",
        border: `1px solid ${on ? C.primaryDashed : C.control}`,
        background: on ? C.primarySoft : "#fff",
        color: on ? C.primary : C.text,
        fontWeight: on ? 600 : 400,
      }}
    >
      {children}
    </button>
  );
}

// --- Project 목록 ---------------------------------------------------------------------------

function ListTab({ sid, data }: { sid: number; data: RegistrationList }) {
  const [params, setParams] = useSearchParams();
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [shown, setShown] = useState<string[]>(
    () => loadColumns(sid) ?? data.columns.slice(0, 3).map((c) => c.key),
  );
  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v == null) next.delete(k);
      else next.set(k, v);
    }
    setParams(next);
  };
  const toggleColumn = (key: string) => {
    const next = shown.includes(key) ? shown.filter((k) => k !== key) : [...shown, key];
    const ordered = data.columns.map((c) => c.key).filter((k) => next.includes(k));
    setShown(ordered);
    saveColumns(sid, ordered);
  };
  const toggleRow = (id: number, on: boolean) =>
    setPicked((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const visible = data.columns.filter((c) => shown.includes(c.key));
  const team = params.get("team") === "mine" ? "mine" : "all";

  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Select
          aria-label="Status"
          size="small"
          value={params.get("status") ?? ""}
          onChange={(v) => update({ status: v || null })}
          options={[
            { value: "", label: "All" },
            ...Object.entries(STATUS_TEXT).map(([value, label]) => ({ value, label })),
          ]}
          style={{ width: 140 }}
        />
        <Segmented
          size="small"
          value={team}
          onChange={(v) => update({ team: v === "all" ? null : String(v) })}
          options={[
            { value: "all", label: "All" },
            { value: "mine", label: "My team" },
          ]}
        />
        <span style={{ fontSize: 12, fontWeight: 600, color: C.textStrong, marginLeft: 8 }}>
          Inputs to show
        </span>
        {data.columns.map((c) => {
          const on = shown.includes(c.key);
          return (
            <Pick key={c.key} on={on} onClick={() => toggleColumn(c.key)}>
              {on ? `${c.label} ✓` : c.label}
            </Pick>
          );
        })}
        <span style={{ flexGrow: 1 }} />
        <Button
          type="primary"
          disabled={picked.size === 0}
          onClick={() =>
            setParams({
              tab: "compare",
              regs: data.rows
                .filter((r) => picked.has(r.registrationId))
                .map((r) => r.registrationId)
                .join(","),
            })
          }
        >
          {`Compare ${picked.size} selected`}
        </Button>
      </div>
      <Table<ListRow>
        size="small"
        pagination={false}
        rowKey="registrationId"
        dataSource={data.rows}
        columns={[
          {
            key: "pick",
            width: 34,
            render: (_, r) => (
              <Checkbox
                aria-label="Select to compare"
                checked={picked.has(r.registrationId)}
                onChange={(e) => toggleRow(r.registrationId, e.target.checked)}
              />
            ),
          },
          {
            title: "Project / Revision",
            key: "reg",
            render: (_, r) => (
              <Link to={`/registrations/${r.registrationId}`}>
                <b>{regLabel(r)}</b>
              </Link>
            ),
          },
          {
            title: "Status",
            key: "status",
            render: (_, r) => <StatusBadge status={r.status} missingCount={r.missingCount} />,
          },
          {
            title: "Version",
            key: "ver",
            render: (_, r) => <Tag variant="filled">{`v${r.versionNo}`}</Tag>,
          },
          { title: "Support period", key: "period", render: (_, r) => period(r) },
          ...visible.map((c: ListColumn) => ({
            title: c.label,
            key: `col-${c.key}`,
            render: (_: unknown, r: ListRow) => {
              const vals = r.values[c.key] ?? [];
              if (!vals.length)
                return <span style={{ color: C.faint }}>{c.kind === "SECTION" ? "0" : "─"}</span>;
              return (
                <span className={c.kind === "INPUT" ? "mono" : undefined}>{vals.join(", ")}</span>
              );
            },
          })),
        ]}
      />
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        Rows: every Project and Revision with this System · Your column choice is remembered in this
        browser · Per-Item Input Groups show as Item lists
      </Typography.Text>
    </Space>
  );
}

// --- 값 비교 ---------------------------------------------------------------------------------

function ValueCell({ cell, regId }: { cell: CompareCell; regId: number }) {
  if (cell.absent === "NOT_IN_VERSION")
    return <span style={{ color: C.muted }}>{`Not in v${cell.versionNo}`}</span>;
  if (cell.absent === "NO_ITEM") return <span style={{ color: C.muted }}>No Items</span>;
  if (!cell.values.length) return <StatusBadge status="INCOMPLETE" missingCount={0} />;
  return (
    <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
      <Link to={`/registrations/${regId}`} className="mono">
        {cell.values.join(", ")}
      </Link>
      {cell.source === "DEFAULT" && <SourceBadge kind="default" />}
      {cell.source === "LINK" && (
        <span style={{ fontSize: 11, fontWeight: 600, color: C.primary }}>Linked</span>
      )}
    </span>
  );
}

function CompareTab({ sid }: { sid: number }) {
  const [params, setParams] = useSearchParams();
  const regs = (params.get("regs") ?? "").split(",").map(Number).filter(Boolean);
  const base = params.get("base") ? Number(params.get("base")) : regs[0];
  const [onlyDiff, setOnlyDiff] = useState(false);
  const compare = useQuery({
    queryKey: ["system-compare", sid, regs.join(","), base],
    enabled: regs.length > 0,
    queryFn: () =>
      apiFetch<Compare>(
        `/systems/${sid}/compare?regs=${regs.join(",")}${base ? `&base=${base}` : ""}`,
      ),
  });
  const all = useQuery({
    queryKey: ["system-registrations", sid, "all", ""],
    queryFn: () => apiFetch<RegistrationList>(`/systems/${sid}/registrations?team=all`),
  });
  const go = (nextRegs: number[], nextBase?: number) => {
    const p: Record<string, string> = { tab: "compare", regs: nextRegs.join(",") };
    if (nextBase && nextRegs.includes(nextBase)) p.base = String(nextBase);
    setParams(p);
  };
  const candidates = (all.data?.rows ?? []).filter((r) => !regs.includes(r.registrationId));
  const data = compare.data;
  const rows = (data?.rows ?? []).filter(
    (r) => !onlyDiff || Object.values(r.cells).some((c) => c.diff),
  );
  const diffCount = (data?.rows ?? []).reduce(
    (n, r) => n + Object.values(r.cells).filter((c) => c.diff).length,
    0,
  );
  const lonelyItems = new Set(
    (data?.rows ?? [])
      .filter((r) => r.item && Object.values(r.cells).some((c) => c.absent === "NO_ITEM"))
      .map((r) => `${r.sectionKey}/${r.item}`),
  ).size;

  // Section line, then Item line, then the Input rows (canvas F7).
  const lines: ({ kind: "section" | "item"; text: string } | { kind: "row"; row: CompareRow })[] =
    [];
  let lastSection = "";
  let lastItem: string | null = null;
  for (const r of rows) {
    if (r.sectionKey !== lastSection) {
      lines.push({
        kind: "section",
        text: r.item != null ? `${r.sectionName} · Items compared by name` : r.sectionName,
      });
      lastSection = r.sectionKey;
      lastItem = null;
    }
    if (r.item != null && r.item !== lastItem) {
      lines.push({ kind: "item", text: r.item });
      lastItem = r.item;
    }
    lines.push({ kind: "row", row: r });
  }
  const span = (data?.columns.length ?? 0) + 1;

  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: C.textStrong }}>Compared</span>
        {data?.columns.map((c) => {
          const isBase = c.registrationId === data.base;
          const text = `${isBase ? "Base · " : ""}${c.label} · v${c.versionNo}`;
          return (
            <span key={c.registrationId} style={{ display: "inline-flex", alignItems: "center" }}>
              <Pick on onClick={() => go(regs, c.registrationId)}>
                {text}
              </Pick>
              <Button
                type="text"
                size="small"
                aria-label={`Remove ${c.label}`}
                onClick={() =>
                  go(
                    regs.filter((x) => x !== c.registrationId),
                    base,
                  )
                }
              >
                ✕
              </Button>
            </span>
          );
        })}
        <Select
          aria-label="+ Add to compare"
          size="small"
          placeholder="+ Add to compare"
          value={null}
          showSearch
          optionFilterProp="label"
          onChange={(v) => v && go([...regs, v], base)}
          options={candidates.map((r) => ({ value: r.registrationId, label: regLabel(r) }))}
          style={{ width: 180 }}
        />
        <span style={{ flexGrow: 1 }} />
        <Checkbox checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)}>
          Differences only
        </Checkbox>
        {data && (
          <span style={{ fontSize: 12, color: C.muted }}>
            {`${diffCount} different values · ${lonelyItems} Items on one side only`}
          </span>
        )}
      </div>
      {regs.length === 0 ? (
        <Typography.Text type="secondary">Choose Projects to compare</Typography.Text>
      ) : !data ? (
        <Spin />
      ) : (
        <>
          {data.columns.length < 2 && (
            <Typography.Text type="secondary">Add Projects to compare</Typography.Text>
          )}
          <table
            className="cmp"
            style={{
              width: "100%",
              borderCollapse: "separate",
              borderSpacing: 0,
              background: "#fff",
              border: `1px solid ${C.line}`,
              borderRadius: 8,
            }}
          >
            <thead>
              <tr>
                <th style={{ width: 230, ...TH }}>Input</th>
                {data.columns.map((c) => (
                  <th key={c.registrationId} style={TH}>
                    <Space size={6}>
                      {c.label}
                      <Tag variant="filled">{`v${c.versionNo}`}</Tag>
                      <StatusBadge status={c.status} missingCount={c.missingCount} />
                    </Space>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lines.map((l, i) =>
                l.kind === "row" ? (
                  <tr key={i}>
                    <td style={{ ...TD, paddingLeft: l.row.item != null ? 24 : 12 }}>
                      {l.row.label}
                      {l.row.required && <span style={{ color: C.required }}> *</span>}
                    </td>
                    {data.columns.map((c) => {
                      const cell = l.row.cells[String(c.registrationId)];
                      const isBase = c.registrationId === data.base;
                      return (
                        <td
                          key={c.registrationId}
                          data-base={isBase ? "true" : undefined}
                          data-diff={cell.diff ? "true" : undefined}
                          style={{
                            ...TD,
                            background: cell.diff ? "#fff4e3" : isBase ? "#f4f7fc" : undefined,
                          }}
                        >
                          <ValueCell cell={cell} regId={c.registrationId} />
                        </td>
                      );
                    })}
                  </tr>
                ) : (
                  <tr key={i}>
                    <td
                      colSpan={span}
                      style={{
                        ...TD,
                        background: l.kind === "section" ? "#eef1f5" : "#f8f9fb",
                        fontWeight: l.kind === "section" ? 700 : 600,
                        fontSize: l.kind === "section" ? 12 : 13,
                      }}
                    >
                      {l.text}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            The first column is the base (click a chip to change it) · Cells that differ are
            highlighted · Rows match by Input Key, so different versions compare · Click a value to
            open that Project's form
          </Typography.Text>
        </>
      )}
    </Space>
  );
}

const TH = {
  fontSize: 12,
  fontWeight: 600,
  color: C.textSub,
  textAlign: "left" as const,
  padding: "10px 12px",
  background: C.headBg,
  borderBottom: `1px solid ${C.line}`,
};
const TD = {
  padding: "9px 12px",
  borderBottom: `1px solid ${C.lineSoft}`,
  verticalAlign: "middle" as const,
};

// --- page ------------------------------------------------------------------------------------

export function SystemViewPage() {
  const sid = Number(useParams().sid);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const tab = params.get("tab") === "compare" ? "compare" : "list";
  const team = params.get("team") === "mine" ? "mine" : "all";
  const status = params.get("status") ?? "";
  const list = useQuery({
    queryKey: ["system-registrations", sid, team, status],
    queryFn: () =>
      apiFetch<RegistrationList>(
        `/systems/${sid}/registrations?team=${team}${status ? `&status=${status}` : ""}`,
      ),
  });
  if (!list.data) return <Spin />;
  const s = list.data.system;
  const total = Object.values(list.data.counts).reduce((a, b) => a + b, 0);
  const desc = [
    s.description,
    `Owners: ${s.owners.join(", ") || "none"}`,
    s.latestVersionNo != null ? `Current v${s.latestVersionNo}` : "Not published",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      <div style={{ display: "flex", gap: 8, fontSize: 12 }}>
        {/* A System page popup has no S1, and no browser back button (screens.md → S5-E). */}
        {isEmbedded() ? (
          <Typography.Link onClick={() => navigate(-1)}>← Back</Typography.Link>
        ) : (
          <ParentLink to={overviewUrl()} text="Project Systems" icon={<TableOutlined />} />
        )}
        <span style={{ color: C.muted }}>/ By System</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Typography.Title level={1} style={TITLE}>
          {s.systemName}
        </Typography.Title>
        <Tag variant="filled">{s.scope}</Tag>
        <Typography.Text type="secondary">{desc}</Typography.Text>
        <span style={{ flexGrow: 1 }} />
        {(["IN_PROGRESS", "INCOMPLETE", "DONE"] as const).map((st) => (
          <span
            key={st}
            style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12 }}
          >
            <StatusBadge status={st} />
            <b data-testid={`count-${st}`} style={{ fontSize: 14 }}>
              {list.data.counts[st] ?? 0}
            </b>
          </span>
        ))}
      </div>
      <Tabs
        type="card"
        activeKey={tab}
        onChange={(t) => setParams(t === "list" ? {} : { tab: t })}
        destroyOnHidden
        items={[
          {
            key: "list",
            label: `Projects · ${total}`,
            children: <ListTab sid={sid} data={list.data} />,
          },
          { key: "compare", label: "Compare values", children: <CompareTab sid={sid} /> },
        ]}
      />
    </Space>
  );
}
