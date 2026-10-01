// S9 의존 그래프: layout, path highlighting and filters, as pure functions of GET /admin/graph.
import dagre from "@dagrejs/dagre";
import type { Graph } from "../../api/types";

export const NODE_W = 150;
export const NODE_H = 44;

/** Top-left position of each System, predecessors left of successors (dagre, LR). */
export function layoutGraph(graph: Graph): Map<number, { x: number; y: number }> {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: "LR", nodesep: 26, ranksep: 90 });
  g.setDefaultEdgeLabel(() => ({}));
  for (const n of graph.nodes) g.setNode(String(n.systemId), { width: NODE_W, height: NODE_H });
  for (const e of graph.edges) g.setEdge(String(e.from), String(e.to));
  dagre.layout(g);
  const out = new Map<number, { x: number; y: number }>();
  for (const n of graph.nodes) {
    const p = g.node(String(n.systemId));
    out.set(n.systemId, { x: p.x - NODE_W / 2, y: p.y - NODE_H / 2 });
  }
  return out;
}

export const edgeId = (from: number, to: number) => `${from}-${to}`;

/** The System with all its predecessors and successors (transitively), and the edges between. */
export function pathOf(graph: Graph, id: number): { nodes: Set<number>; edges: Set<string> } {
  const nodes = new Set([id]);
  const edges = new Set<string>();
  const walk = (start: number, forward: boolean) => {
    const stack = [start];
    while (stack.length) {
      const cur = stack.pop()!;
      for (const e of graph.edges) {
        const [here, next] = forward ? [e.from, e.to] : [e.to, e.from];
        if (here !== cur) continue;
        edges.add(edgeId(e.from, e.to));
        if (!nodes.has(next)) {
          nodes.add(next);
          stack.push(next);
        }
      }
    }
  };
  walk(id, true);
  walk(id, false);
  return { nodes, edges };
}

/** Systems of the Scope whose name matches, with their direct neighbours; edges among them. */
export function filterGraph(graph: Graph, q: string, scope: "ALL" | "P" | "PR"): Graph {
  const inScope = graph.nodes.filter((n) => scope === "ALL" || n.scope === scope);
  const ids = new Set(inScope.map((n) => n.systemId));
  const needle = q.trim().toLowerCase();
  let keep = ids;
  if (needle) {
    const hits = new Set(
      inScope
        .filter((n) => `${n.systemName} ${n.systemCode}`.toLowerCase().includes(needle))
        .map((n) => n.systemId),
    );
    keep = new Set(hits);
    for (const e of graph.edges) {
      if (hits.has(e.from) && ids.has(e.to)) keep.add(e.to);
      if (hits.has(e.to) && ids.has(e.from)) keep.add(e.from);
    }
  }
  return {
    nodes: graph.nodes.filter((n) => keep.has(n.systemId)),
    edges: graph.edges.filter((e) => keep.has(e.from) && keep.has(e.to)),
  };
}
