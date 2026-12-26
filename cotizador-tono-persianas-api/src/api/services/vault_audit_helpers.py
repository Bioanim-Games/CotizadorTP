"""Structured change-diff, user field mutations, and audit log queries for Hidden User Vault."""

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from api.core.auth import VaultSession
from api.core.errors import AppError
from api.models.core import UserProfile, utcnow
from api.models.enums import UserRole
from api.models.security import SecurityAuditLog
from api.schemas.security import VaultAuditLogOut, VaultUserUpdateRequest
from api.services.security_crypto import (
    hash_password,
    normalize_email,
    normalize_operator_code,
    record_security_audit,
    validate_user_password,
)

ROLE_LABELS_ES: dict[UserRole, str] = {
    UserRole.OWNER: "Dueño",
    UserRole.ADMIN: "Administrador",
    UserRole.OPERATOR: "Operador",
}


def status_label_es(is_active: bool) -> str:
    return "Habilitado" if is_active else "Deshabilitado"


def apply_vault_user_field_updates(
    db: Session,
    user: UserProfile,
    payload: VaultUserUpdateRequest,
) -> tuple[list[dict[str, str]], str | None]:
    """Apply validated field updates to user and return (field_changes, status_transition)."""
    field_changes: list[dict[str, str]] = []
    status_transition: str | None = None

    if payload.email is not None:
        email = normalize_email(payload.email)
        if email != user.email.lower():
            dup = db.scalar(
                select(UserProfile).where(func.lower(UserProfile.email) == email, UserProfile.id != user.id)
            )
            if dup is not None:
                raise AppError(
                    code="EMAIL_EXISTS",
                    message=f"Ya existe otro usuario con el correo {email}.",
                    status_code=409,
                )
            field_changes.append({"field": "email", "label": "Correo", "from": user.email, "to": email})
            user.email = email

    if payload.full_name is not None:
        clean_name = payload.full_name.strip()
        if clean_name != user.full_name:
            field_changes.append({"field": "full_name", "label": "Nombre", "from": user.full_name, "to": clean_name})
            user.full_name = clean_name

    if payload.operator_code is not None:
        clean_code = normalize_operator_code(payload.operator_code)
        if clean_code != user.operator_code:
            field_changes.append(
                {"field": "operator_code", "label": "Código folio", "from": user.operator_code, "to": clean_code}
            )
            user.operator_code = clean_code

    if payload.role is not None and payload.role != user.role:
        field_changes.append(
            {
                "field": "role",
                "label": "Rol",
                "from": ROLE_LABELS_ES.get(user.role, user.role.value),
                "to": ROLE_LABELS_ES.get(payload.role, payload.role.value),
            }
        )
        user.role = payload.role

    if payload.is_active is not None and payload.is_active != user.is_active:
        field_changes.append(
            {
                "field": "is_active",
                "label": "Estado",
                "from": status_label_es(user.is_active),
                "to": status_label_es(payload.is_active),
            }
        )
        status_transition = "ENABLED" if payload.is_active else "DISABLED"
        user.is_active = payload.is_active

    if payload.new_password:
        validate_user_password(payload.new_password)
        user.password_hash = hash_password(payload.new_password)
        user.password_updated_at = utcnow()
        user.failed_login_attempts = 0
        user.locked_until = None
        field_changes.append(
            {"field": "password", "label": "Contraseña", "from": "Anterior", "to": "Restablecida"}
        )

    if payload.must_change_password is not None and payload.must_change_password != user.must_change_password:
        field_changes.append(
            {
                "field": "must_change_password",
                "label": "Cambio de contraseña obligatorio",
                "from": "Sí" if user.must_change_password else "No",
                "to": "Sí" if payload.must_change_password else "No",
            }
        )
        user.must_change_password = payload.must_change_password

    return field_changes, status_transition


def query_vault_audit_logs(
    db: Session,
    limit: int = 100,
    target_user_id: uuid.UUID | None = None,
) -> list[VaultAuditLogOut]:
    safe_limit = max(1, min(limit, 200))
    stmt = select(SecurityAuditLog).order_by(SecurityAuditLog.created_at.desc())
    if target_user_id is not None:
        stmt = stmt.where(SecurityAuditLog.target_user_id == target_user_id)
    logs = list(db.scalars(stmt.limit(safe_limit)).all())
    user_ids = {
        uid for log in logs for uid in (log.actor_user_id, log.target_user_id) if uid is not None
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


def record_user_created_audit(
    db: Session,
    user: UserProfile,
    session: VaultSession,
) -> None:
    record_security_audit(
        db,
        event_type="VAULT_USER_CREATED",
        actor_user_id=session.actor_user_id,
        target_user_id=user.id,
        details={
            "full_name": user.full_name,
            "email": user.email,
            "role": user.role.value,
            "role_label": ROLE_LABELS_ES.get(user.role, user.role.value),
            "operator_code": user.operator_code,
            "is_active": bool(user.is_active),
            "actor_source": session.actor_source,
        },
    )


def record_user_update_audits(
    db: Session,
    user: UserProfile,
    session: VaultSession,
    field_changes: list[dict[str, str]],
    status_transition: str | None,
) -> None:
    """Emit explicit enable/disable events and/or detailed VAULT_USER_UPDATED with before/after diffs."""
    if not field_changes:
        return

    non_status_changes = [c for c in field_changes if c["field"] != "is_active"]

    if non_status_changes:
        record_security_audit(
            db,
            event_type="VAULT_USER_UPDATED",
            actor_user_id=session.actor_user_id,
            target_user_id=user.id,
            details={
                "field_changes": field_changes,
                "actor_source": session.actor_source,
            },
        )

    if status_transition == "ENABLED":
        record_security_audit(
            db,
            event_type="VAULT_USER_ENABLED",
            actor_user_id=session.actor_user_id,
            target_user_id=user.id,
            details={
                "field_changes": [
                    {
                        "field": "is_active",
                        "label": "Estado",
                        "from": "Deshabilitado",
                        "to": "Habilitado",
                    }
                ],
                "actor_source": session.actor_source,
            },
        )
    elif status_transition == "DISABLED":
        record_security_audit(
            db,
            event_type="VAULT_USER_DISABLED",
            actor_user_id=session.actor_user_id,
            target_user_id=user.id,
            details={
                "field_changes": [
                    {
                        "field": "is_active",
                        "label": "Estado",
                        "from": "Habilitado",
                        "to": "Deshabilitado",
                    }
                ],
                "actor_source": session.actor_source,
            },
        )
