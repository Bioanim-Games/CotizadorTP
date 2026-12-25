"""Hidden User Vault service: DB master password setup/unlock, brute-force lock, user CRUD, and audit logs."""

from datetime import timedelta
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from api.core.auth import VaultSession
from api.core.config import get_settings
from api.core.errors import AppError
from api.models.core import UserProfile, utcnow
from api.models.enums import UserRole
from api.models.security import SecurityAuditLog
from api.schemas.security import (
    RotateMasterPasswordRequest,
    VaultAuditLogOut,
    VaultSetupRequest,
    VaultStatusOut,
    VaultUnlockRequest,
    VaultUnlockResponse,
    VaultUserCreateRequest,
    VaultUserOut,
    VaultUserUpdateRequest,
)
from api.services.security_crypto import (
    as_utc,
    create_vault_token,
    ensure_security_config,
    hash_password,
    normalize_email,
    normalize_operator_code,
    record_security_audit,
    validate_master_password,
    validate_user_password,
    verify_password,
)

MAX_VAULT_ATTEMPTS = 5
VAULT_LOCK_MINUTES = 15

_ROLE_SORT_ORDER = {UserRole.OWNER: 0, UserRole.ADMIN: 1, UserRole.OPERATOR: 2}


def get_vault_status(db: Session) -> VaultStatusOut:
    cfg = ensure_security_config(db)
    now = utcnow()
    locked_until = as_utc(cfg.vault_locked_until)
    is_locked = locked_until is not None and locked_until > now
    return VaultStatusOut(
        configured=bool(cfg.vault_password_hash),
        is_locked=is_locked,
        locked_until=locked_until if is_locked else None,
    )


def setup_vault(db: Session, payload: VaultSetupRequest) -> VaultUnlockResponse:
    cfg = ensure_security_config(db)
    if cfg.vault_password_hash:
        raise AppError(
            code="VAULT_ALREADY_CONFIGURED",
            message="La Llave Maestra de la Bóveda ya fue configurada. Usa el formulario de desbloqueo.",
            status_code=409,
        )
    validate_master_password(payload.master_password)
    cfg.vault_password_hash = hash_password(payload.master_password)
    cfg.vault_failed_attempts = 0
    cfg.vault_locked_until = None
    record_security_audit(db, event_type="VAULT_INITIALIZED", details={"source": "WEB_SETUP"})
    db.commit()
    token, expires_at = create_vault_token(db, actor_source="MASTER_PASSWORD")
    return VaultUnlockResponse(
        vault_token=token,
        expires_at=expires_at,
        actor_source="MASTER_PASSWORD",
    )


def unlock_vault(
    db: Session,
    payload: VaultUnlockRequest,
    current_user: UserProfile | None,
) -> VaultUnlockResponse:
    cfg = ensure_security_config(db)
    now = utcnow()

    if payload.mode == "owner":
        if current_user is None:
            raise AppError(
                code="UNAUTHORIZED",
                message="Debes iniciar sesión como Dueño para usar este modo de desbloqueo.",
                status_code=401,
            )
        if current_user.role != UserRole.OWNER:
            raise AppError(
                code="OWNER_REQUIRED",
                message="Solo el Dueño o la Llave Maestra pueden abrir la Bóveda Privada.",
                status_code=403,
            )
        settings = get_settings()
        if current_user.password_hash or settings.auth_enforce_passwords:
            if not payload.owner_password or not verify_password(
                payload.owner_password, current_user.password_hash
            ):
                record_security_audit(
                    db,
                    event_type="VAULT_UNLOCK_FAILED",
                    actor_user_id=current_user.id,
                    details={"mode": "OWNER_SESSION"},
                )
                db.commit()
                raise AppError(
                    code="INVALID_OWNER_PASSWORD",
                    message="La contraseña del Dueño no es correcta.",
                    status_code=401,
                )
        record_security_audit(
            db,
            event_type="VAULT_UNLOCKED",
            actor_user_id=current_user.id,
            details={"mode": "OWNER_SESSION"},
        )
        db.commit()
        token, expires_at = create_vault_token(
            db, actor_source="OWNER_SESSION", actor_user_id=current_user.id
        )
        return VaultUnlockResponse(
            vault_token=token,
            expires_at=expires_at,
            actor_source="OWNER_SESSION",
        )

    # Master password mode
    if not cfg.vault_password_hash:
        raise AppError(
            code="VAULT_NOT_CONFIGURED",
            message="La Llave Maestra aún no está configurada. Realiza la configuración inicial primero.",
            status_code=400,
        )
    locked_until = as_utc(cfg.vault_locked_until)
    if locked_until is not None and locked_until > now:
        remaining_min = max(1, int((locked_until - now).total_seconds() // 60) + 1)
        raise AppError(
            code="VAULT_LOCKED",
            message=(
                f"La Bóveda está bloqueada temporalmente por intentos fallidos. "
                f"Intenta nuevamente en {remaining_min} minuto(s)."
            ),
            status_code=429,
        )

    if not payload.master_password or not verify_password(payload.master_password, cfg.vault_password_hash):
        cfg.vault_failed_attempts = (cfg.vault_failed_attempts or 0) + 1
        if cfg.vault_failed_attempts >= MAX_VAULT_ATTEMPTS:
            cfg.vault_locked_until = now + timedelta(minutes=VAULT_LOCK_MINUTES)
        record_security_audit(
            db,
            event_type="VAULT_UNLOCK_FAILED",
            details={"mode": "MASTER_PASSWORD", "failed_attempts": cfg.vault_failed_attempts},
        )
        db.commit()
        raise AppError(
            code="INVALID_MASTER_PASSWORD",
            message="Llave Maestra incorrecta.",
            status_code=401,
        )

    cfg.vault_failed_attempts = 0
    cfg.vault_locked_until = None
    record_security_audit(db, event_type="VAULT_UNLOCKED", details={"mode": "MASTER_PASSWORD"})
    db.commit()
    token, expires_at = create_vault_token(db, actor_source="MASTER_PASSWORD")
    return VaultUnlockResponse(
        vault_token=token,
        expires_at=expires_at,
        actor_source="MASTER_PASSWORD",
    )


def list_vault_users(db: Session) -> list[VaultUserOut]:
    users = list(db.scalars(select(UserProfile)).all())
    users.sort(key=lambda u: (_ROLE_SORT_ORDER.get(u.role, 9), u.full_name.lower()))
    return [VaultUserOut.model_validate(u) for u in users]


def create_vault_user(
    db: Session,
    payload: VaultUserCreateRequest,
    session: VaultSession,
) -> VaultUserOut:
    email = normalize_email(payload.email)
    op_code = normalize_operator_code(payload.operator_code)
    validate_user_password(payload.password)

    existing = db.scalar(select(UserProfile).where(func.lower(UserProfile.email) == email))
    if existing is not None:
        raise AppError(
            code="EMAIL_EXISTS",
            message=f"Ya existe un usuario registrado con el correo {email}.",
            status_code=409,
        )

    user = UserProfile(
        email=email,
        full_name=payload.full_name.strip(),
        role=payload.role,
        operator_code=op_code,
        is_active=True,
        password_hash=hash_password(payload.password),
        must_change_password=payload.must_change_password,
        password_updated_at=utcnow(),
    )
    db.add(user)
    db.flush()
    record_security_audit(
        db,
        event_type="VAULT_USER_CREATED",
        actor_user_id=session.actor_user_id,
        target_user_id=user.id,
        details={"email": user.email, "role": user.role.value, "actor_source": session.actor_source},
    )
    db.commit()
    db.refresh(user)
    return VaultUserOut.model_validate(user)


def _count_other_active_owners(db: Session, exclude_user_id: uuid.UUID) -> int:
    return (
        db.scalar(
            select(func.count())
            .select_from(UserProfile)
            .where(
                UserProfile.role == UserRole.OWNER,
                UserProfile.is_active.is_(True),
                UserProfile.id != exclude_user_id,
            )
        )
        or 0
    )


def update_vault_user(
    db: Session,
    user_id: uuid.UUID,
    payload: VaultUserUpdateRequest,
    session: VaultSession,
) -> VaultUserOut:
    user = db.get(UserProfile, user_id)
    if user is None:
        raise AppError(code="USER_NOT_FOUND", message="El usuario no fue encontrado.", status_code=404)

    changes: dict[str, object] = {}

    if payload.email is not None:
        email = normalize_email(payload.email)
        if email != user.email.lower():
            dup = db.scalar(
                select(UserProfile).where(
                    func.lower(UserProfile.email) == email, UserProfile.id != user.id
                )
            )
            if dup is not None:
                raise AppError(
                    code="EMAIL_EXISTS",
                    message=f"Ya existe otro usuario con el correo {email}.",
                    status_code=409,
                )
            user.email = email
            changes["email"] = email

    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
        changes["full_name"] = user.full_name

    if payload.operator_code is not None:
        user.operator_code = normalize_operator_code(payload.operator_code)
        changes["operator_code"] = user.operator_code

    next_role = payload.role if payload.role is not None else user.role
    next_active = payload.is_active if payload.is_active is not None else user.is_active
    if user.role == UserRole.OWNER and user.is_active:
        if (next_role != UserRole.OWNER or not next_active) and _count_other_active_owners(
            db, user.id
        ) == 0:
            raise AppError(
                code="LAST_OWNER_PROTECTED",
                message="No puedes desactivar ni cambiar el rol del último Dueño activo del sistema.",
                status_code=409,
            )

    if payload.role is not None and payload.role != user.role:
        user.role = payload.role
        changes["role"] = payload.role.value

    if payload.is_active is not None and payload.is_active != user.is_active:
        user.is_active = payload.is_active
        changes["is_active"] = payload.is_active

    if payload.new_password:
        validate_user_password(payload.new_password)
        user.password_hash = hash_password(payload.new_password)
        user.password_updated_at = utcnow()
        user.failed_login_attempts = 0
        user.locked_until = None
        changes["password_reset"] = True

    if payload.must_change_password is not None:
        user.must_change_password = payload.must_change_password
        changes["must_change_password"] = payload.must_change_password

    record_security_audit(
        db,
        event_type="VAULT_USER_UPDATED",
        actor_user_id=session.actor_user_id,
        target_user_id=user.id,
        details={"changes": changes, "actor_source": session.actor_source},
    )
    db.commit()
    db.refresh(user)
    return VaultUserOut.model_validate(user)


def unlock_vault_user(db: Session, user_id: uuid.UUID, session: VaultSession) -> VaultUserOut:
    user = db.get(UserProfile, user_id)
    if user is None:
        raise AppError(code="USER_NOT_FOUND", message="El usuario no fue encontrado.", status_code=404)
    user.failed_login_attempts = 0
    user.locked_until = None
    record_security_audit(
        db,
        event_type="VAULT_USER_UNLOCKED",
        actor_user_id=session.actor_user_id,
        target_user_id=user.id,
        details={"actor_source": session.actor_source},
    )
    db.commit()
    db.refresh(user)
    return VaultUserOut.model_validate(user)


def rotate_master_password(
    db: Session,
    payload: RotateMasterPasswordRequest,
    session: VaultSession,
) -> dict[str, str]:
    cfg = ensure_security_config(db)
    if not verify_password(payload.current_master_password, cfg.vault_password_hash):
        raise AppError(
            code="INVALID_MASTER_PASSWORD",
            message="La Llave Maestra actual no es correcta.",
            status_code=401,
        )
    validate_master_password(payload.new_master_password)
    cfg.vault_password_hash = hash_password(payload.new_master_password)
    cfg.vault_failed_attempts = 0
    cfg.vault_locked_until = None
    record_security_audit(
        db,
        event_type="VAULT_MASTER_PASSWORD_ROTATED",
        actor_user_id=session.actor_user_id,
        details={"actor_source": session.actor_source},
    )
    db.commit()
    return {"message": "Llave Maestra actualizada correctamente."}


def list_vault_audit_logs(db: Session, limit: int = 50) -> list[VaultAuditLogOut]:
    logs = list(
        db.scalars(
            select(SecurityAuditLog).order_by(SecurityAuditLog.created_at.desc()).limit(limit)
        ).all()
    )
    user_ids = {
        uid
        for log in logs
        for uid in (log.actor_user_id, log.target_user_id)
        if uid is not None
    }
    name_map: dict[uuid.UUID, str] = {}
    if user_ids:
        rows = db.scalars(select(UserProfile).where(UserProfile.id.in_(user_ids))).all()
        name_map = {u.id: f"{u.full_name} ({u.email})" for u in rows}

    return [
        VaultAuditLogOut(
            id=log.id,
            event_type=log.event_type,
            actor_user_id=log.actor_user_id,
            actor_name=name_map.get(log.actor_user_id) if log.actor_user_id else None,
            target_user_id=log.target_user_id,
            target_name=name_map.get(log.target_user_id) if log.target_user_id else None,
            details_json=log.details_json or {},
            created_at=log.created_at,
        )
        for log in logs
    ]
