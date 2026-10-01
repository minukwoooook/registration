import { describe, expect, it } from "vitest";
import type { Graph } from "../../api/types";
import { filterGraph, layoutGraph, pathOf } from "./graphModel";

const node = (systemId: number, systemCode: string, scope: "P" | "PR") => ({
  systemId,
  systemCode,
  systemName: systemCode,
  scope,
  published: true,
  use: true,
});

// JIRA → DVFS → PERF, BUS → DVFS, LOG alone
const GRAPH: Graph = {
  nodes: [
    node(1, "JIRA", "P"),
    node(2, "DVFS", "PR"),
    node(3, "PERF", "PR"),
    node(4, "BUS", "P"),
    node(5, "LOG", "PR"),
  ],
  edges: [
    { from: 1, to: 2, links: [] },
    { from: 2, to: 3, links: [] },
    { from: 4, to: 2, links: [] },
  ],
};

describe("graphModel", () => {
  it("lays predecessors out left of their successors", () => {
    const pos = layoutGraph(GRAPH);
    expect(pos.get(1)!.x).toBeLessThan(pos.get(2)!.x);
    expect(pos.get(2)!.x).toBeLessThan(pos.get(3)!.x);
    expect(pos.size).toBe(5);
  });

  it("finds every predecessor and successor path of a System", () => {
    const p = pathOf(GRAPH, 2);
    expect([...p.nodes].sort()).toEqual([1, 2, 3, 4]);
    expect(p.edges).toEqual(new Set(["1-2", "2-3", "4-2"]));
    expect([...pathOf(GRAPH, 3).nodes].sort()).toEqual([1, 2, 3, 4]);
    expect([...pathOf(GRAPH, 5).nodes]).toEqual([5]);
  });

  it("filters by name and Scope, keeping edges between what is left", () => {
    const pOnly = filterGraph(GRAPH, "", "P");
    expect(pOnly.nodes.map((n) => n.systemCode)).toEqual(["JIRA", "BUS"]);
    expect(pOnly.edges).toEqual([]);
    const byName = filterGraph(GRAPH, "dv", "ALL");
    // A search keeps the matches and their neighbours, so the context stays visible.
    expect(byName.nodes.map((n) => n.systemCode)).toEqual(["JIRA", "DVFS", "PERF", "BUS"]);
    expect(byName.edges).toHaveLength(3);
  });
});
