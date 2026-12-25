"""App JWT verification, optional Supabase fallback, Vault session guards, and Owner/Admin/Operator guards."""

from dataclasses import dataclass
import uuid

from fastapi import Depends, Header
import jwt
from sqlalchemy import select
from sqlalchemy.orm import Session

from api.core.config import get_settings
from api.core.database import get_db
from api.core.errors import AppError
from api.models.core import UserProfile
from api.models.enums import UserRole
from api.services.security_crypto import decode_app_jwt

DEV_OWNER_ID = uuid.UUID("00000000-0000-0000-0000-000000000001")
DEV_OPERATOR_ID = uuid.UUID("00000000-0000-0000-0000-000000000002")
DEV_ADMIN_ID = uuid.UUID("00000000-0000-0000-0000-000000000003")

_DEV_PROFILES: dict[UserRole, tuple[uuid.UUID, str, str, str]] = {
    UserRole.OWNER: (DEV_OWNER_ID, "dueno@tonopersianas.mx", "Dueño Toño Persianas", "AP"),
    UserRole.ADMIN: (DEV_ADMIN_ID, "admin@tonopersianas.mx", "Administrador Toño Persianas", "AD"),
    UserRole.OPERATOR: (DEV_OPERATOR_ID, "operador@tonopersianas.mx", "Operador Toño Persianas", "OP"),
}


@dataclass(frozen=True)
class VaultSession:
    actor_source: str
    actor_user_id: uuid.UUID | None


def _ensure_dev_user(db: Session, role: UserRole) -> UserProfile:
    user_id, email, full_name, op_code = _DEV_PROFILES[role]
    profile = db.get(UserProfile, user_id)
    if profile is not None:
        return profile
    by_email = db.scalar(select(UserProfile).where(UserProfile.email == email))
    if by_email is not None:
        return by_email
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
    """Ensure Dueño, Administrador, and Operador demo profiles exist when auth_dev_mode is active."""
    for role in (UserRole.OWNER, UserRole.ADMIN, UserRole.OPERATOR):
        _ensure_dev_user(db, role)


def ensure_primary_owner(db: Session) -> UserProfile:
    """Return the primary active Dueño from DB, creating a default DB owner only if none exists yet."""
    owner = db.scalar(
        select(UserProfile)
        .where(UserProfile.role == UserRole.OWNER, UserProfile.is_active.is_(True))
        .order_by(UserProfile.created_at.asc())
    )
    if owner is not None:
        return owner
    return _ensure_dev_user(db, UserRole.OWNER)


def _decode_supabase_jwt(token: str) -> dict:
    settings = get_settings()
    if not settings.supabase_jwt_secret:
        raise AppError(
            code="INVALID_TOKEN",
            message="Tu sesión expiró o el token de acceso no es válido. Inicia sesión nuevamente.",
            status_code=401,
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


def _resolve_bearer_user(db: Session, token: str) -> UserProfile:
    settings = get_settings()
    if settings.auth_dev_mode and token in {"dev-owner", "dev-admin", "dev-operator"}:
        token_role = {
            "dev-owner": UserRole.OWNER,
            "dev-admin": UserRole.ADMIN,
            "dev-operator": UserRole.OPERATOR,
        }[token]
        return _ensure_dev_user(db, token_role)

    try:
        payload = decode_app_jwt(db, token, expected_type="access")
    except AppError:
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
    return _resolve_bearer_user(db, parts[1].strip())


def get_optional_current_user(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> UserProfile | None:
    if not authorization:
        return None
    parts = authorization.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise AppError(
            code="INVALID_AUTH_HEADER",
            message="Encabezado de autorización inválido.",
            status_code=401,
        )
    return _resolve_bearer_user(db, parts[1].strip())


def require_vault_session(
    x_vault_token: str | None = Header(default=None, alias="X-Vault-Token"),
    db: Session = Depends(get_db),
) -> VaultSession:
    if not x_vault_token or not x_vault_token.strip():
        raise AppError(
            code="VAULT_UNAUTHORIZED",
            message="La Bóveda está bloqueada. Ingresa la Llave Maestra para continuar.",
            status_code=401,
        )
    payload = decode_app_jwt(db, x_vault_token.strip(), expected_type="vault")
    sub = payload.get("sub")
    actor_user_id: uuid.UUID | None = None
    if sub and sub != "master":
        try:
            actor_user_id = uuid.UUID(str(sub))
        except ValueError:
            actor_user_id = None
    return VaultSession(
        actor_source=str(payload.get("actor_source") or "MASTER_PASSWORD"),
        actor_user_id=actor_user_id,
    )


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
