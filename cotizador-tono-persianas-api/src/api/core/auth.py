"""Supabase Auth JWT verification and Owner/Admin/Operator role guards."""

import uuid

import jwt
from fastapi import Depends, Header
from sqlalchemy.orm import Session

from api.core.config import get_settings
from api.core.database import get_db
from api.core.errors import AppError
from api.models.core import UserProfile
from api.models.enums import UserRole

DEV_OWNER_ID = uuid.UUID("00000000-0000-0000-0000-000000000001")
DEV_OPERATOR_ID = uuid.UUID("00000000-0000-0000-0000-000000000002")
DEV_ADMIN_ID = uuid.UUID("00000000-0000-0000-0000-000000000003")

_DEV_PROFILES: dict[UserRole, tuple[uuid.UUID, str, str, str]] = {
    UserRole.OWNER: (DEV_OWNER_ID, "dueno@tonopersianas.mx", "Dueño Toño Persianas", "AP"),
    UserRole.ADMIN: (DEV_ADMIN_ID, "admin@tonopersianas.mx", "Administrador Toño Persianas", "AD"),
    UserRole.OPERATOR: (DEV_OPERATOR_ID, "operador@tonopersianas.mx", "Operador Toño Persianas", "OP"),
}


def _ensure_dev_user(db: Session, role: UserRole) -> UserProfile:
    user_id, email, full_name, op_code = _DEV_PROFILES[role]
    profile = db.get(UserProfile, user_id)
    if profile is not None:
        return profile
    profile = UserProfile(
        id=user_id,
        email=email,
        full_name=full_name,
        role=role,
        operator_code=op_code,
        is_active=True,
    )
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return profile


def ensure_all_dev_users(db: Session) -> None:
    """Ensure Dueño, Administrador, and Operador demo profiles exist in dev mode."""
    for role in (UserRole.OWNER, UserRole.ADMIN, UserRole.OPERATOR):
        _ensure_dev_user(db, role)


def _decode_supabase_jwt(token: str) -> dict:
    settings = get_settings()
    if not settings.supabase_jwt_secret:
        raise AppError(
            code="AUTH_NOT_CONFIGURED",
            message="La autenticación con Supabase no está configurada en el servidor.",
            status_code=500,
        )
    try:
        return jwt.decode(
            token,
            settings.supabase_jwt_secret,
            algorithms=["HS256"],
            audience=settings.supabase_jwt_audience,
        )
    except jwt.PyJWTError as exc:
        raise AppError(
            code="INVALID_TOKEN",
            message="Tu sesión expiró o el token de acceso no es válido. Inicia sesión nuevamente.",
            status_code=401,
        ) from exc


def get_current_user(
    authorization: str | None = Header(default=None),
    x_dev_role: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> UserProfile:
    settings = get_settings()
    if not authorization:
        if settings.auth_dev_mode:
            role_raw = (x_dev_role or "").lower()
            if role_raw == "operator":
                role = UserRole.OPERATOR
            elif role_raw == "admin":
                role = UserRole.ADMIN
            else:
                role = UserRole.OWNER
            return _ensure_dev_user(db, role)
        raise AppError(
            code="UNAUTHORIZED",
            message="Debes iniciar sesión para acceder a Toño Persianas.",
            status_code=401,
        )

    parts = authorization.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise AppError(
            code="INVALID_AUTH_HEADER",
            message="Encabezado de autorización inválido.",
            status_code=401,
        )

    token = parts[1].strip()
    if settings.auth_dev_mode and token in {"dev-owner", "dev-admin", "dev-operator"}:
        token_role = {
            "dev-owner": UserRole.OWNER,
            "dev-admin": UserRole.ADMIN,
            "dev-operator": UserRole.OPERATOR,
        }[token]
        return _ensure_dev_user(db, token_role)

    payload = _decode_supabase_jwt(token)
    sub = payload.get("sub")
    if not sub:
        raise AppError(
            code="INVALID_TOKEN",
            message="Token sin identificador de usuario válido.",
            status_code=401,
        )
    try:
        user_uuid = uuid.UUID(str(sub))
    except ValueError as exc:
        raise AppError(
            code="INVALID_TOKEN",
            message="Identificador de usuario inválido en el token.",
            status_code=401,
        ) from exc

    profile = db.get(UserProfile, user_uuid)
    if profile is None or not profile.is_active:
        raise AppError(
            code="FORBIDDEN_USER",
            message="Tu cuenta no tiene acceso activo a Toño Persianas.",
            status_code=403,
        )
    return profile


def require_owner(user: UserProfile = Depends(get_current_user)) -> UserProfile:
    if user.role not in {UserRole.OWNER, UserRole.ADMIN}:
        raise AppError(
            code="OWNER_REQUIRED",
            message="Esta acción solo está permitida para el Dueño o Administrador.",
            status_code=403,
        )
    return user


def require_admin_or_owner(user: UserProfile = Depends(get_current_user)) -> UserProfile:
    return require_owner(user)
