"""/admin/action-plugins: registered Checkbox plugins and their params (S8 property panel)."""

from fastapi import APIRouter

from app.actions import registry
from app.models.admin import ActionPluginOut, PluginParamOut

router = APIRouter(prefix="/action-plugins")


@router.get("", response_model=list[ActionPluginOut])
def list_plugins():
    return [
        ActionPluginOut(
            key=p.key,
            label=p.label,
            params=[
                PluginParamOut(name=x.name, label=x.label, required=x.required) for x in p.params
            ],
        )
        for p in registry.all_plugins()
    ]
