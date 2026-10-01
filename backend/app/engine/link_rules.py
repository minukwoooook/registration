"""Predecessor rules that need no DB: type compatibility of an Input link, cycles in the
predecessor graph, and the order of a registration plan (spec.md → 선후행 관계, 선행 Input 연결,
선행 System 순차 등록).
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Port:
    """The end of a link: an Input's type and, for a Button, whether it takes many values."""

    type: str
    multi: bool


def compatible(src: Port, dst: Port) -> bool:
    """Same type (a Button also the same multi), or Text taking a Dropdown or a single Button.
    Checkbox never links."""
    if "CHECKBOX" in (src.type, dst.type):
        return False
    if src == dst:
        return True
    return dst.type == "TEXT" and (
        src.type == "DROPDOWN" or (src.type == "BUTTON" and not src.multi)
    )


def _ancestors(deps: dict, start, skip) -> set:
    """Everything `start` depends on through `deps` (successor -> predecessors), not passing
    through `skip`'s current list."""
    seen: set = set()
    stack = [start]
    while stack:
        node = stack.pop()
        for p in () if node == skip else deps.get(node, ()):
            if p not in seen:
                seen.add(p)
                stack.append(p)
    return seen


def creates_cycle(deps: dict, system, new_preds: set) -> bool:
    """Whether giving `system` the predecessors `new_preds` (replacing its list) closes a loop."""
    return any(p == system or system in _ancestors(deps, p, system) for p in new_preds)


Cell = tuple[str, str | None]  # (input key, item name)


@dataclass(frozen=True)
class PredFacts:
    """The predecessor Registration a link reads from."""

    deactivated: bool
    sources: dict[str, bool]  # Input keys of its version -> in an Item Section
    cells: dict[Cell, list[str]]  # values of its active cells


@dataclass(frozen=True)
class Resolved:
    values: list[str] | None  # None: the link is broken, the stored value is left as it is
    issue: str | None  # PRED_EMPTY / PRED_DEACTIVATED, None when there is a value


def resolve(pred: PredFacts | None, listed: bool, source_key: str, item: str | None) -> Resolved:
    """The predecessor value for one successor cell (spec.md → 선행 Input 연결). A source in the
    common Section gives every Item the same value; Item → Item matches the Item name."""
    if not listed or pred is None or source_key not in pred.sources:
        return Resolved(None, "PRED_EMPTY")
    if pred.deactivated:
        return Resolved(None, "PRED_DEACTIVATED")
    values = pred.cells.get((source_key, item if pred.sources[source_key] else None), [])
    return Resolved(values, None if values else "PRED_EMPTY")


def next_value(mode: str, current: list[str], r: Resolved) -> list[str] | None:
    """What to write into the successor cell, or None to leave it. Link follows the predecessor
    (also to empty); Prefill only fills an empty cell."""
    if r.values is None:
        return None
    if mode == "LINK":
        return r.values if r.values != current else None
    return r.values if r.values and not current else None


def plan_order(target, preds: dict, registered: set) -> list:
    """Every unregistered ancestor of `target` (also beyond a registered one), predecessors
    first, then `target` itself."""
    order: list = []
    done: set = set()

    def visit(node) -> None:
        if node in done:
            return
        done.add(node)
        for p in preds.get(node, []):
            visit(p)
        if node == target or node not in registered:
            order.append(node)

    visit(target)
    return order
