"""Authentication and self-service profile password routes."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from api.core.auth import get_current_user
from api.core.database import get_db
from api.models.core import UserProfile
from api.schemas.core import UserProfileOut
from api.schemas.security import AuthStatusOut, ChangePasswordRequest, LoginRequest, LoginResponse
from api.services.auth_service import change_own_password, get_auth_status, login_user

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


@router.get("/status", response_model=AuthStatusOut)
def read_auth_status(db: Session = Depends(get_db)) -> AuthStatusOut:
    return get_auth_status(db)


@router.post("/login", response_model=LoginResponse)
def post_login(payload: LoginRequest, db: Session = Depends(get_db)) -> LoginResponse:
    return login_user(db, payload)


@router.post("/change-password", response_model=UserProfileOut)
def post_change_password(
    payload: ChangePasswordRequest,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserProfileOut:
    return change_own_password(db, user, payload)
