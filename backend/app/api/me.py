from fastapi import APIRouter, Depends

from app.auth.adapter import CurrentUser, current_user

router = APIRouter()


@router.get("/me", response_model=CurrentUser, response_model_by_alias=True)
def me(user: CurrentUser = Depends(current_user)) -> CurrentUser:
    return user
