"""/admin/option-apis: the registered option APIs for the S8 property panel, and running one
for the S8 preview (spec.md → 옵션 API, docs/api.md → ADMIN).

ADMIN is checked on a connection that goes back to the pool at once, and the call runs without
one, so a slow outside system holds no connection (ADR-0042).
"""

from fastapi import APIRouter, Depends, Request

from app.api.errors import ApiError
from app.auth.adapter import require_admin_released
from app.db import unit_of_work
from app.engine.draft_validator import DraftContext, option_api_call_violations
from app.models.admin import (
    JiraInstanceOut,
    OptionApiOut,
    OptionApiParamOut,
    OptionApisOut,
    OptionApiTestIn,
)
from app.models.registrations import OptionOut, OptionsOut
from app.models.systems import Scope
from app.option_apis import registry
from app.option_apis.registry import OptionContext
from app.repositories import projects, revisions
from app.services.runtime import ApiCall, OptionApiCalls

router = APIRouter(prefix="/admin/option-apis", dependencies=[Depends(require_admin_released)])


@router.get("", response_model=OptionApisOut)
def list_option_apis():
    return OptionApisOut(
        apis=[
            OptionApiOut(
                key=a.key,
                label=a.label,
                params=[
                    OptionApiParamOut(name=p.name, label=p.label, required=p.required, kind=p.kind)
                    for p in a.params
                ],
            )
            for a in registry.all_apis()
        ],
        jira_instances=[
            JiraInstanceOut(key=k, name=n) for k, n in registry.jira_connections().items()
        ],
    )


def _checks() -> DraftContext:
    return DraftContext(
        scope=Scope.PR,
        subcat_need_revision={},
        attr_specs={},
        codes={},
        queries={},
        fixed_sections={},
        fixed_inputs={},
        option_apis={
            a.key: {p.name: (p.required, p.kind) for p in a.params} for a in registry.all_apis()
        },
        jira_keys=frozenset(registry.jira_connections()),
    )


@router.post("/test", response_model=OptionsOut)
def test_option_api(body: OptionApiTestIn, request: Request):
    fields = option_api_call_violations(body.api_key, body.params, _checks())
    if fields:
        raise ApiError(400, "VALIDATION_FAILED", "옵션 API 설정을 확인하세요", fields)
    project_code = revision = None
    if body.project_id is not None:
        with unit_of_work(request.app.state.pool) as conn:
            p = projects.get(conn, body.project_id)
            r = revisions.get(conn, body.revision_id) if body.revision_id else None
            project_code, revision = (p.code if p else None), (r.name if r else None)
    call = ApiCall(
        body.api_key, tuple(sorted(body.params.items())), OptionContext(project_code, revision)
    )
    pairs = OptionApiCalls().run(call)
    return OptionsOut(options=[OptionOut(value=v, label=lab) for v, lab in pairs], truncated=False)
