"""DB-backed authentication and self-service profile password service (Stage 1 transition + Stage 2 ready)."""

from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from api.core.auth import ensure_primary_owner
from api.core.config import get_settings
from api.core.errors import AppError
from api.models.core import UserProfile, utcnow
from api.schemas.core import UserProfileOut
from api.schemas.security import AuthStatusOut, ChangePasswordRequest, LoginRequest, LoginResponse
from api.services.security_crypto import (
    as_utc,
    create_access_token,
    hash_password,
    record_security_audit,
    validate_user_password,
    verify_password,
)

MAX_LOGIN_ATTEMPTS = 5
LOGIN_LOCK_MINUTES = 15


def get_auth_status(db: Session) -> AuthStatusOut:
    settings = get_settings()
    users_count = db.scalar(select(func.count()).select_from(UserProfile)) or 0
    return AuthStatusOut(
        auth_enforce_passwords=settings.auth_enforce_passwords,
        totp_feature_enabled=False,
        has_users=users_count > 0,
    )


def _find_user_by_email(db: Session, email: str) -> UserProfile | None:
    cleaned = email.strip().lower()
    if not cleaned:
        return None
    return db.scalar(select(UserProfile).where(func.lower(UserProfile.email) == cleaned))


def login_user(db: Session, payload: LoginRequest) -> LoginResponse:
    settings = get_settings()
    email_raw = (payload.email or "").strip().lower()
    password_raw = payload.password or ""

    if not settings.auth_enforce_passwords:
        if email_raw:
            user = _find_user_by_email(db, email_raw)
            if user is None or not user.is_active:
                raise AppError(
                    code="USER_NOT_FOUND",
                    message="No existe una cuenta activa con ese correo electrónico.",
                    status_code=401,
                )
        else:
            user = ensure_primary_owner(db)

        user.last_login_at = utcnow()
        record_security_audit(
            db,
            event_type="LOGIN_SUCCESS",
            actor_user_id=user.id,
            target_user_id=user.id,
            details={"mode": "STAGE1_TRANSITION", "email": user.email},
        )
        db.commit()
        db.refresh(user)
        return LoginResponse(
            access_token=create_access_token(db, user),
            user=UserProfileOut.model_validate(user),
            transition_mode=True,
        )

    # Strict password login (ready for Stage 2)
    if not email_raw or not password_raw:
        raise AppError(
            code="CREDENTIALS_REQUIRED",
            message="Ingresa tu correo electrónico y contraseña para iniciar sesión.",
            status_code=400,
        )

    user = _find_user_by_email(db, email_raw)
    if user is None or not user.is_active:
        raise AppError(
            code="INVALID_CREDENTIALS",
            message="Correo electrónico o contraseña incorrectos.",
            status_code=401,
        )

    now = utcnow()
    locked_until = as_utc(user.locked_until)
    if locked_until is not None and locked_until > now:
        remaining_min = max(1, int((locked_until - now).total_seconds() // 60) + 1)
        raise AppError(
            code="ACCOUNT_LOCKED",
            message=(
                f"Cuenta bloqueada temporalmente por intentos fallidos. "
                f"Intenta nuevamente en {remaining_min} minuto(s) o solicita desbloqueo al Dueño."
            ),
            status_code=429,
        )

    if not verify_password(password_raw, user.password_hash):
        user.failed_login_attempts = (user.failed_login_attempts or 0) + 1
        if user.failed_login_attempts >= MAX_LOGIN_ATTEMPTS:
            user.locked_until = now + timedelta(minutes=LOGIN_LOCK_MINUTES)
        record_security_audit(
            db,
            event_type="LOGIN_FAILED",
            target_user_id=user.id,
            details={"failed_attempts": user.failed_login_attempts, "email": user.email},
        )
        db.commit()
        raise AppError(
            code="INVALID_CREDENTIALS",
            message="Correo electrónico o contraseña incorrectos.",
            status_code=401,
        )

    user.failed_login_attempts = 0
    user.locked_until = None
    user.last_login_at = now
    record_security_audit(
        db,
        event_type="LOGIN_SUCCESS",
        actor_user_id=user.id,
        target_user_id=user.id,
        details={"mode": "PASSWORD", "email": user.email},
    )
    db.commit()
    db.refresh(user)
    return LoginResponse(
        access_token=create_access_token(db, user),
        user=UserProfileOut.model_validate(user),
        transition_mode=False,
    )


def change_own_password(
    db: Session,
    user: UserProfile,
    payload: ChangePasswordRequest,
) -> UserProfileOut:
    if user.password_hash:
        if not payload.current_password or not verify_password(payload.current_password, user.password_hash):
            raise AppError(
                code="INVALID_CURRENT_PASSWORD",
                message="La contraseña actual no es correcta.",
                status_code=401,
            )
    validate_user_password(payload.new_password)
    user.password_hash = hash_password(payload.new_password)
    user.must_change_password = False
    user.password_updated_at = utcnow()
    user.failed_login_attempts = 0
    user.locked_until = None
    record_security_audit(
        db,
        event_type="PASSWORD_CHANGED",
        actor_user_id=user.id,
        target_user_id=user.id,
        details={"self_service": True},
    )
    db.commit()
    db.refresh(user)
    return UserProfileOut.model_validate(user)
