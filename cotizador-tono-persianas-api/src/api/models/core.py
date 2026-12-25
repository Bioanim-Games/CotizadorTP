"""SQLAlchemy ORM models for users, business settings, installment plans, and clients."""

from datetime import datetime, timezone
from decimal import Decimal
import uuid

from sqlalchemy import (
    Boolean,
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    Numeric,
    SmallInteger,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from api.core.database import Base, JSONBVariant
from api.models.enums import UserRole


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class UserProfile(Base):
    __tablename__ = "user_profiles"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    full_name: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[UserRole] = mapped_column(
        SAEnum(UserRole, name="user_role", native_enum=False),
        nullable=False,
        default=UserRole.OPERATOR,
    )
    operator_code: Mapped[str] = mapped_column(String(4), nullable=False, default="OP")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    password_hash: Mapped[str | None] = mapped_column(Text, nullable=True)
    must_change_password: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    password_updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    totp_secret: Mapped[str | None] = mapped_column(Text, nullable=True)
    totp_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    backup_codes_hashes: Mapped[list] = mapped_column(JSONBVariant, nullable=False, default=list)
    failed_login_attempts: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    @property
    def has_password(self) -> bool:
        return bool(self.password_hash)


class BusinessSettings(Base):
    __tablename__ = "business_settings"

    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True, default=1)
    brand_name: Mapped[str] = mapped_column(Text, nullable=False, default="Toño Persianas")
    slogan: Mapped[str] = mapped_column(
        Text, nullable=False, default="Renovamos con satisfacción el ambiente de tu vida"
    )
    values_line: Mapped[str] = mapped_column(
        Text, nullable=False, default="HONESTIDAD - PROFESIONALISMO - CONFIANZA"
    )
    default_markup_multiplier: Mapped[Decimal] = mapped_column(
        Numeric(6, 4), nullable=False, default=Decimal("2.4500")
    )
    default_currency_code: Mapped[str] = mapped_column(String(3), nullable=False, default="MXN")
    default_currency_suffix: Mapped[str] = mapped_column(String(10), nullable=False, default="M.N.")
    default_tax_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    default_tax_label: Mapped[str] = mapped_column(String(20), nullable=False, default="IVA")
    default_tax_rate: Mapped[Decimal] = mapped_column(
        Numeric(5, 4), nullable=False, default=Decimal("0.1600")
    )
    default_clearance_top_cm: Mapped[Decimal] = mapped_column(
        Numeric(6, 2), nullable=False, default=Decimal("10.00")
    )
    default_clearance_bottom_cm: Mapped[Decimal] = mapped_column(
        Numeric(6, 2), nullable=False, default=Decimal("10.00")
    )
    default_clearance_left_cm: Mapped[Decimal] = mapped_column(
        Numeric(6, 2), nullable=False, default=Decimal("10.00")
    )
    default_clearance_right_cm: Mapped[Decimal] = mapped_column(
        Numeric(6, 2), nullable=False, default=Decimal("10.00")
    )
    tube_allowance_cm: Mapped[Decimal] = mapped_column(
        Numeric(6, 2), nullable=False, default=Decimal("30.00")
    )
    price_lookback_months: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=6)
    commercial_terms: Mapped[list] = mapped_column(JSONBVariant, nullable=False, default=list)
    payment_methods: Mapped[dict] = mapped_column(JSONBVariant, nullable=False, default=dict)
    contact_info: Mapped[dict] = mapped_column(JSONBVariant, nullable=False, default=dict)
    default_observations: Mapped[list] = mapped_column(JSONBVariant, nullable=False, default=list)
    promo_banner_config: Mapped[dict] = mapped_column(
        JSONBVariant, nullable=False, default=lambda: {"enabled": True, "text": "3 MESES SIN INTERÉS"}
    )
    default_visit_service: Mapped[dict] = mapped_column(
        JSONBVariant,
        nullable=False,
        default=lambda: {
            "code": "VZ",
            "description": "VISITA PARA INSTALACIÓN (ZONA METROPOLITANA GDL)",
            "unit_price": 200.0,
            "auto_add": True,
        },
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class PaymentInstallmentPlan(Base):
    __tablename__ = "payment_installment_plans"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    months: Mapped[int] = mapped_column(SmallInteger, unique=True, nullable=False)
    label: Mapped[str] = mapped_column(Text, nullable=False)
    commission_rate: Mapped[Decimal] = mapped_column(Numeric(6, 4), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    display_order: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class Client(Base):
    __tablename__ = "clients"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    full_name: Mapped[str] = mapped_column(Text, nullable=False)
    phone: Mapped[str | None] = mapped_column(String(40))
    email: Mapped[str | None] = mapped_column(Text)
    address: Mapped[str | None] = mapped_column(Text)
    notes: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("user_profiles.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )
