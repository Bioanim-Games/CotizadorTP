"""SQLAlchemy ORM models for vault security configuration, password resets, and audit logs."""

from datetime import datetime
import uuid

from sqlalchemy import DateTime, ForeignKey, SmallInteger, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from api.core.database import Base, JSONBVariant
from api.models.core import utcnow


class SystemSecurityConfig(Base):
    __tablename__ = "system_security_config"

    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True, default=1)
    vault_password_hash: Mapped[str | None] = mapped_column(Text, nullable=True)
    jwt_signing_secret: Mapped[str] = mapped_column(Text, nullable=False)
    vault_failed_attempts: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    vault_locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    code_hash: Mapped[str] = mapped_column(Text, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    issued_by_source: Mapped[str] = mapped_column(String(16), nullable=False, default="VAULT")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class SecurityAuditLog(Base):
    __tablename__ = "security_audit_logs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    event_type: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("user_profiles.id"), nullable=True
    )
    target_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("user_profiles.id"), nullable=True
    )
    details_json: Mapped[dict] = mapped_column(JSONBVariant, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, index=True
    )
