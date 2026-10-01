import { useQuery } from "@tanstack/react-query";
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Card, Input, Select, Space, Spin, Typography } from "antd";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { apiFetch } from "../../api/client";
import type { Graph, SystemInfo } from "../../api/types";
import { AdminToolbar } from "../../app/AdminLayout";
import { C } from "../../app/theme";
import { NODE_H, NODE_W, edgeId, filterGraph, layoutGraph, pathOf } from "./graphModel";

type SystemNodeData = { name: string; scope: string; state: "selected" | "path" | "other" };

/** A System box: name on the left, Scope on the right (canvas "S9 의존 그래프"). */
function SystemNode({ data }: NodeProps<Node<SystemNodeData>>) {
  const selected = data.state === "selected";
  return (
    <div
      style={{
        width: NODE_W,
        height: NODE_H,
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        gap: 6,
        padding: "0 12px",
        borderRadius: 8,
        fontSize: 13,
        fontWeight: 600,
        background: selected ? C.primary : data.state === "path" ? C.primarySoft : "#fff",
        color: selected ? "#fff" : C.text,
        border: `${data.state === "other" ? 1 : 2}px solid ${data.state === "other" ? C.control : C.primary}`,
        opacity: data.state === "other" ? 0.85 : 1,
      }}
    >
      <Handle type="target" position={Position.Left} style={{ visibility: "hidden" }} />
      <span style={{ flexGrow: 1, overflow: "hidden", textOverflow: "ellipsis" }}>{data.name}</span>
      <span style={{ fontSize: 11, fontWeight: 400, color: selected ? "#dbe6f7" : C.muted }}>
        {data.scope}
      </span>
      <Handle type="source" position={Position.Right} style={{ visibility: "hidden" }} />
    </div>
  );
}

const nodeTypes = { system: SystemNode };

// S9 의존 그래프 (/admin/graph?focus=): predecessor → successor, laid out left to right. A click
// highlights every predecessor and successor path and opens the side panel (screens.md → S9).
export function GraphPage() {
  const [params, setParams] = useSearchParams();
  const focus = params.get("focus") ? Number(params.get("focus")) : null;
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<"ALL" | "P" | "PR">("ALL");
  const graph = useQuery({
    queryKey: ["admin", "graph"],
    queryFn: () => apiFetch<Graph>("/admin/graph"),
  });
  const systems = useQuery({
    queryKey: ["admin", "systems"],
    queryFn: () => apiFetch<SystemInfo[]>("/admin/systems"),
  });

  const shown = useMemo(
    () => (graph.data ? filterGraph(graph.data, q, scope) : null),
    [graph.data, q, scope],
  );
  const flow = useMemo(() => {
    if (!shown || !graph.data) return { nodes: [], edges: [] };
    const pos = layoutGraph(shown);
    const path = focus != null ? pathOf(graph.data, focus) : null;
    const nodes: Node<SystemNodeData>[] = shown.nodes.map((n) => ({
      id: String(n.systemId),
      type: "system",
      position: pos.get(n.systemId)!,
      data: {
        name: n.systemName,
        scope: n.scope,
        state: n.systemId === focus ? "selected" : path?.nodes.has(n.systemId) ? "path" : "other",
      },
    }));
    const edges: Edge[] = shown.edges.map((e) => {
      const on = path?.edges.has(edgeId(e.from, e.to)) ?? false;
      const color = on ? C.primary : "#b6bcc4";
      return {
        id: edgeId(e.from, e.to),
        source: String(e.from),
        target: String(e.to),
        style: { stroke: color, strokeWidth: on ? 2 : 1.2 },
        markerEnd: { type: MarkerType.ArrowClosed, color },
      };
    });
    return { nodes, edges };
  }, [shown, graph.data, focus]);

  if (!graph.data) return <Spin />;
  const byId = new Map(graph.data.nodes.map((n) => [n.systemId, n]));
  const picked = focus != null ? byId.get(focus) : undefined;

  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      <AdminToolbar>
        <Input
          aria-label="System 이름 검색"
          placeholder="System 이름 검색"
          style={{ width: 200 }}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Select
          aria-label="Scope"
          style={{ width: 150 }}
          value={scope}
          onChange={setScope}
          options={[
            { value: "ALL", label: "Scope 전체", title: "Scope 전체" },
            { value: "P", label: "Project 공통", title: "Project 공통" },
            { value: "PR", label: "Revision별", title: "Revision별" },
          ]}
        />
      </AdminToolbar>
      <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
        <Card size="small" style={{ flexGrow: 1, minWidth: 0 }}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            왼쪽 → 오른쪽 = 선행 → 후행 · 노드를 누르면 선행·후행 경로를 강조합니다 · 확대/축소,
            끌어서 이동
          </Typography.Text>
          <div style={{ height: 480 }} aria-label="System 의존 그래프" role="img">
            <ReactFlow
              nodes={flow.nodes}
              edges={flow.edges}
              nodeTypes={nodeTypes}
              nodesDraggable={false}
              nodesConnectable={false}
              fitView
              onNodeClick={(_, n) => setParams({ focus: n.id })}
              onPaneClick={() => setParams({})}
            >
              <Background gap={16} color={C.lineSoft} />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>
        </Card>
        <Card
          size="small"
          role="region"
          aria-label="선택한 System"
          style={{ width: 280, flexShrink: 0 }}
        >
          {picked ? (
            <Panel
              graph={graph.data}
              id={picked.systemId}
              owners={
                systems.data?.find((s) => s.id === picked.systemId)?.owners.map((o) => o.name) ?? []
              }
            />
          ) : (
            <Typography.Text type="secondary">그래프에서 System을 고르세요</Typography.Text>
          )}
        </Card>
      </div>
    </Space>
  );
}

function Panel({ graph, id, owners }: { graph: Graph; id: number; owners: string[] }) {
  const byId = new Map(graph.nodes.map((n) => [n.systemId, n]));
  const me = byId.get(id)!;
  const into = graph.edges.filter((e) => e.to === id);
  const out = graph.edges.filter((e) => e.from === id);
  const code = (sid: number) => byId.get(sid)?.systemCode ?? String(sid);
  const lines = [
    ...into.flatMap((e) =>
      e.links.map((l) => `${code(e.from)}.${l.sourceInputKey} → ${l.inputKey} (${l.mode})`),
    ),
    ...out.flatMap((e) =>
      e.links.map((l) => `${l.sourceInputKey} → ${code(e.to)}.${l.inputKey} (${l.mode})`),
    ),
  ];
  const list = (edges: typeof into, pick: (e: (typeof into)[number]) => number) =>
    edges.length === 0 ? (
      <Typography.Text type="secondary">없음</Typography.Text>
    ) : (
      edges.map((e) => <div key={pick(e)}>{byId.get(pick(e))?.systemName}</div>)
    );
  return (
    <Space orientation="vertical" size={10} style={{ width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <b style={{ fontSize: 15 }}>{me.systemName}</b>
        <span
          style={{
            height: 20,
            padding: "0 6px",
            borderRadius: 4,
            background: C.chipBg,
            fontSize: 11,
            fontWeight: 600,
          }}
        >
          {me.scope}
        </span>
      </div>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {`담당 ${owners.join(", ") || "없음"}`}
      </Typography.Text>
      <div>
        <div className="reg-label">선행</div>
        {list(into, (e) => e.from)}
      </div>
      <div>
        <div className="reg-label">후행</div>
        {list(out, (e) => e.to)}
      </div>
      <div>
        <div className="reg-label">연결된 Input</div>
        {lines.length === 0 ? (
          <Typography.Text type="secondary">없음</Typography.Text>
        ) : (
          lines.map((l) => (
            <div key={l} className="mono" style={{ fontSize: 12, lineHeight: 1.7 }}>
              {l}
            </div>
          ))
        )}
      </div>
      <Link to={`/admin/systems/${id}?tab=deps`}>System 편집 열기</Link>
    </Space>
  );
}
