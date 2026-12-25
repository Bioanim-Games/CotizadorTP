"""Cryptographic helpers (scrypt password hashing, HS256 JWTs, vault config bootstrap, and audit logging)."""

import base64
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import re
import secrets
from typing import Any
import uuid

import jwt
from sqlalchemy.orm import Session

from api.core.config import get_settings
from api.core.errors import AppError
from api.models.core import UserProfile, utcnow
from api.models.security import SecurityAuditLog, SystemSecurityConfig

SCRYPT_N = 16384
SCRYPT_R = 8
SCRYPT_P = 1
SCRYPT_DKLEN = 32
JWT_ISSUER = "tono-persianas"
MIN_USER_PASSWORD_LEN = 8
MIN_MASTER_PASSWORD_LEN = 10


def as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def hash_password(plain: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(
        plain.encode("utf-8"),
        salt=salt,
        n=SCRYPT_N,
        r=SCRYPT_R,
        p=SCRYPT_P,
        dklen=SCRYPT_DKLEN,
    )
    salt_b64 = base64.b64encode(salt).decode("ascii")
    dk_b64 = base64.b64encode(dk).decode("ascii")
    return f"scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${salt_b64}${dk_b64}"


def verify_password(plain: str, stored_hash: str | None) -> bool:
    if not plain or not stored_hash:
        return False
    parts = stored_hash.split("$")
    if len(parts) != 6 or parts[0] != "scrypt":
        return False
    try:
        n = int(parts[1])
        r = int(parts[2])
        p = int(parts[3])
        salt = base64.b64decode(parts[4].encode("ascii"))
        expected = base64.b64decode(parts[5].encode("ascii"))
    except (ValueError, TypeError):
        return False
    computed = hashlib.scrypt(
        plain.encode("utf-8"),
        salt=salt,
        n=n,
        r=r,
        p=p,
        dklen=len(expected),
    )
    return hmac.compare_digest(computed, expected)


def validate_user_password(password: str) -> None:
    if len(password or "") < MIN_USER_PASSWORD_LEN:
        raise AppError(
            code="WEAK_PASSWORD",
            message=f"La contraseña debe tener al menos {MIN_USER_PASSWORD_LEN} caracteres.",
            status_code=400,
        )


def validate_master_password(password: str) -> None:
    if len(password or "") < MIN_MASTER_PASSWORD_LEN:
        raise AppError(
            code="WEAK_MASTER_PASSWORD",
            message=f"La Llave Maestra debe tener al menos {MIN_MASTER_PASSWORD_LEN} caracteres.",
            status_code=400,
        )


def normalize_email(email: str) -> str:
    cleaned = (email or "").strip().lower()
    if "@" not in cleaned or "." not in cleaned.split("@", 1)[-1]:
        raise AppError(
            code="INVALID_EMAIL",
            message="Ingresa un correo electrónico válido.",
            status_code=400,
        )
    return cleaned


def normalize_operator_code(code: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9]", "", (code or "").strip()).upper()
    if len(cleaned) < 2 or len(cleaned) > 4:
        raise AppError(
            code="INVALID_OPERATOR_CODE",
            message="El código de operador debe tener entre 2 y 4 letras o números (ej. AP, AD, OP).",
            status_code=400,
        )
    return cleaned


def ensure_security_config(db: Session) -> SystemSecurityConfig:
    """Ensure singleton security config row exists and seed vault master hash from env if configured."""
    settings = get_settings()
    cfg = db.get(SystemSecurityConfig, 1)
    if cfg is None:
        cfg = SystemSecurityConfig(
            id=1,
            jwt_signing_secret=settings.app_jwt_secret.strip() or secrets.token_hex(32),
            vault_password_hash=None,
            vault_failed_attempts=0,
            vault_locked_until=None,
        )
        if settings.vault_master_password.strip():
            cfg.vault_password_hash = hash_password(settings.vault_master_password.strip())
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
        return cfg

    changed = False
    if not cfg.jwt_signing_secret:
        cfg.jwt_signing_secret = settings.app_jwt_secret.strip() or secrets.token_hex(32)
        changed = True
    if not cfg.vault_password_hash and settings.vault_master_password.strip():
        cfg.vault_password_hash = hash_password(settings.vault_master_password.strip())
        changed = True
    if changed:
        db.commit()
        db.refresh(cfg)
    return cfg


def get_effective_jwt_secret(db: Session) -> str:
    settings = get_settings()
    if settings.app_jwt_secret.strip():
        return settings.app_jwt_secret.strip()
    return ensure_security_config(db).jwt_signing_secret


def create_access_token(db: Session, user: UserProfile) -> str:
    settings = get_settings()
    now = utcnow()
    exp = now + timedelta(minutes=settings.jwt_access_token_minutes)
    payload = {
        "sub": str(user.id),
        "role": user.role.value,
        "typ": "access",
        "iss": JWT_ISSUER,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    return jwt.encode(payload, get_effective_jwt_secret(db), algorithm="HS256")


def create_vault_token(
    db: Session,
    actor_source: str,
    actor_user_id: uuid.UUID | None = None,
) -> tuple[str, datetime]:
    settings = get_settings()
    now = utcnow()
    exp = now + timedelta(minutes=settings.vault_session_minutes)
    payload = {
        "sub": str(actor_user_id) if actor_user_id else "master",
        "typ": "vault",
        "actor_source": actor_source,
        "iss": JWT_ISSUER,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    token = jwt.encode(payload, get_effective_jwt_secret(db), algorithm="HS256")
    return token, exp


def decode_app_jwt(db: Session, token: str, expected_type: str) -> dict[str, Any]:
    try:
        payload = jwt.decode(
            token,
            get_effective_jwt_secret(db),
            algorithms=["HS256"],
            issuer=JWT_ISSUER,
        )
    except jwt.PyJWTError as exc:
        raise AppError(
            code="INVALID_TOKEN",
            message="Tu sesión expiró o el token de acceso no es válido. Inicia sesión nuevamente.",
            status_code=401,
        ) from exc

    if payload.get("typ") != expected_type:
        raise AppError(
            code="INVALID_TOKEN_TYPE",
            message="Tipo de token inválido para esta operación.",
            status_code=401,
        )
    return payload


def record_security_audit(
    db: Session,
    event_type: str,
    actor_user_id: uuid.UUID | None = None,
    target_user_id: uuid.UUID | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    db.add(
        SecurityAuditLog(
            event_type=event_type,
            actor_user_id=actor_user_id,
            target_user_id=target_user_id,
            details_json=details or {},
        )
    )
