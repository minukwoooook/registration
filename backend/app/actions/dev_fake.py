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
        return "OK", "확인했습니다"
    return "FAIL", f"{prefix}로 시작하지 않습니다"


DEV_PREFIX = Plugin(
    key="dev_prefix",
    label="(로컬) 접두어 확인",
    params=(Param("value", "확인할 값"), Param("prefix", "접두어", required=False)),
    run=_run,
)
