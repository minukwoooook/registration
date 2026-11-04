"""/admin/aliases: Related Teams and Team Aliases of many Projects at once (S11)."""

import oracledb
from fastapi import APIRouter, Depends

from app.api.projects import check_teams, project_or_404
from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.models.projects import BulkAliasesPut, ProjectTeamsOut
from app.repositories import projects

router = APIRouter(prefix="/aliases")


def _list(conn: oracledb.Connection) -> list[ProjectTeamsOut]:
    return [
        ProjectTeamsOut(
            project_id=p.id,
            code=p.code,
            name=p.name,
            teams=projects.teams(conn, p.id),
            aliases=projects.aliases(conn, p.id),
        )
        for p in projects.list_all(conn)
    ]


@router.get("", response_model=list[ProjectTeamsOut])
def list_all(conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return _list(conn)


@router.put("", response_model=list[ProjectTeamsOut])
def put_all(
    body: BulkAliasesPut,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    for item in body.projects:
        project_or_404(conn, item.project_id)
        if item.teams is not None:
            check_teams(conn, item.teams, "teams")
            projects.set_teams(conn, item.project_id, item.teams, user.user_id)
        if item.aliases is not None:
            check_teams(conn, [a.team_code for a in item.aliases], "aliases")
            projects.set_aliases(conn, item.project_id, item.aliases, user.user_id)
    return _list(conn)
