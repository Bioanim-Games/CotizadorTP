"""SQLAlchemy ORM models for Safe Mass Uploader preview sessions and audit logs."""

from datetime import datetime, timedelta
import uuid

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from api.core.database import Base, JSONBVariant
from api.models.core import utcnow


def _two_hours_from_now() -> datetime:
    return utcnow() + timedelta(hours=2)


class ImportPreviewSession(Base):
    __tablename__ = "import_preview_sessions"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    filename: Mapped[str] = mapped_column(Text, nullable=False)
    file_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    summary: Mapped[dict] = mapped_column(JSONBVariant, nullable=False, default=dict)
    new_rows: Mapped[list] = mapped_column(JSONBVariant, nullable=False, default=list)
    append_purchase_rows: Mapped[list] = mapped_column(JSONBVariant, nullable=False, default=list)
    changed_rows: Mapped[list] = mapped_column(JSONBVariant, nullable=False, default=list)
    invalid_rows: Mapped[list] = mapped_column(JSONBVariant, nullable=False, default=list)
    created_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("user_profiles.id"), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_two_hours_from_now
    )
    applied_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class ImportAuditLog(Base):
    __tablename__ = "import_audit_logs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    preview_session_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("import_preview_sessions.id")
    )
    filename: Mapped[str] = mapped_column(Text, nullable=False)
    file_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    inserted_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    appended_purchases_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    skipped_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    permanent_override_confirmed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    diff_snapshot: Mapped[list] = mapped_column(JSONBVariant, nullable=False, default=list)
    performed_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("user_profiles.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
