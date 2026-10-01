"""Models for predecessors, dependents, the dependency graph and registration plans."""

from pydantic import Field

from app.models.base import CamelModel


class PredecessorsPut(CamelModel):
    system_ids: list[int]


class SystemBriefOut(CamelModel):
    system_id: int
    system_code: str
    system_name: str
    scope: str


class PredecessorsOut(CamelModel):
    predecessors: list[SystemBriefOut]


class LinkReference(CamelModel):
    system_id: int
    system_code: str
    system_name: str
    version: str  # "v<no>" or "Draft"
    input_key: str
    source_input_key: str
    mode: str


class DependentsOut(CamelModel):
    successors: list[SystemBriefOut]
    references: list[LinkReference]


class GraphNode(SystemBriefOut):
    published: bool
    use: bool


class GraphLink(CamelModel):
    input_key: str
    source_input_key: str
    mode: str


class GraphEdge(CamelModel):
    from_: int = Field(alias="from")
    to: int
    links: list[GraphLink]


class GraphOut(CamelModel):
    nodes: list[GraphNode]
    edges: list[GraphEdge]
