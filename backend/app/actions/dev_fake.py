"""A fake plugin for local tests and E2E only (registered when DEV_PLUGINS_ENABLED is set).

OK when `value` starts with `prefix` (default "OK"); the value "ERROR" raises, to exercise
execution errors.
"""

from app.actions.registry import ActionContext, Param, Plugin


def _run(params: dict[str, str], ctx: ActionContext) -> tuple[str, str]:
    value, prefix = params.get("value", ""), params.get("prefix") or "OK"
    if value == "ERROR":
        raise RuntimeError("fake plugin error")
    if value.startswith(prefix):
        return "OK", "Verified"
    return "FAIL", f"Doesn't start with {prefix}"


DEV_PREFIX = Plugin(
    key="dev_prefix",
    label="(local) prefix check",
    params=(Param("value", "Value to check"), Param("prefix", "Prefix", required=False)),
    run=_run,
)
