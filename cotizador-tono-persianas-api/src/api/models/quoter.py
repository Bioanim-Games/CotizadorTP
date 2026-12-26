"""SQLAlchemy ORM models for BOM templates, quotes, blinds, overrides, and PDF archives."""

from datetime import datetime
from decimal import Decimal
import uuid

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from api.core.database import Base, JSONBVariant
from api.models.core import UserProfile, utcnow
from api.models.enums import (
    BomCalcRule,
    CatalogKind,
    DiscountType,
    OverrideTargetType,
    PdfSourceType,
    QuoteStatus,
)


class BomTemplate(Base):
    __tablename__ = "bom_templates"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    catalog_kind: Mapped[CatalogKind] = mapped_column(
        SAEnum(CatalogKind, name="catalog_kind", native_enum=False),
        nullable=False,
        default=CatalogKind.PRODUCT,
    )
    fabric_category_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("fabric_categories.id")
    )
    is_master: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    parent_template_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("bom_templates.id"))
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("user_profiles.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    items: Mapped[list["BomTemplateItem"]] = relationship(
        back_populates="template", cascade="all, delete-orphan", order_by="BomTemplateItem.sort_order"
    )


class BomTemplateItem(Base):
    __tablename__ = "bom_template_items"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    template_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("bom_templates.id", ondelete="CASCADE"), nullable=False, index=True
    )
    material_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("materials.id"), nullable=False)
    calc_rule: Mapped[BomCalcRule] = mapped_column(
        SAEnum(BomCalcRule, name="bom_calc_rule", native_enum=False), nullable=False
    )
    quantity_factor: Mapped[Decimal] = mapped_column(
        Numeric(10, 4), nullable=False, default=Decimal("1.0000")
    )
    is_required: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    sort_order: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)

    template: Mapped["BomTemplate"] = relationship(back_populates="items")


class QuoteYearCounter(Base):
    __tablename__ = "quote_year_counters"

    year: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    last_seq: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class Quote(Base):
    __tablename__ = "quotes"
    __table_args__ = (UniqueConstraint("folio_year", "yearly_seq", name="uq_quote_year_seq"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    client_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("clients.id"))
    client_name_snapshot: Mapped[str] = mapped_column(Text, nullable=False)
    client_address_snapshot: Mapped[str | None] = mapped_column(Text)
    client_phone_snapshot: Mapped[str | None] = mapped_column(String(40))
    folio_base: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    folio_year: Mapped[int] = mapped_column(SmallInteger, nullable=False, index=True)
    yearly_seq: Mapped[int | None] = mapped_column(Integer)
    folio_display: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    is_folio_finalized: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    status: Mapped[QuoteStatus] = mapped_column(
        SAEnum(QuoteStatus, name="quote_status", native_enum=False),
        nullable=False,
        default=QuoteStatus.BORRADOR,
    )
    currency_code: Mapped[str] = mapped_column(String(3), nullable=False, default="MXN")
    currency_suffix: Mapped[str] = mapped_column(String(10), nullable=False, default="M.N.")
    tax_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    tax_label: Mapped[str] = mapped_column(String(20), nullable=False, default="IVA")
    tax_rate: Mapped[Decimal] = mapped_column(Numeric(5, 4), nullable=False, default=Decimal("0.1600"))
    markup_multiplier: Mapped[Decimal] = mapped_column(
        Numeric(6, 4), nullable=False, default=Decimal("2.4500")
    )
    discount_code: Mapped[str | None] = mapped_column(String(32))
    discount_label: Mapped[str | None] = mapped_column(Text)
    discount_type: Mapped[DiscountType] = mapped_column(
        SAEnum(DiscountType, name="discount_type", native_enum=False),
        nullable=False,
        default=DiscountType.NONE,
    )
    discount_value: Mapped[Decimal] = mapped_column(Numeric(12, 4), nullable=False, default=Decimal("0"))
    subtotal_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0"))
    discount_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0"))
    taxable_base: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0"))
    tax_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0"))
    total_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0"))
    total_blinds_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    has_manual_overrides: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    has_stale_prices: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    observations: Mapped[str | None] = mapped_column(Text)
    calculation_snapshot: Mapped[dict] = mapped_column(JSONBVariant, nullable=False, default=dict)
    cloned_from_quote_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("quotes.id"))
    owner_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("user_profiles.id"), nullable=False, index=True
    )
    created_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("user_profiles.id"), nullable=False)
    updated_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("user_profiles.id"), nullable=False)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    sold_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cancelled_from_status: Mapped[QuoteStatus | None] = mapped_column(
        SAEnum(QuoteStatus, name="quote_status", native_enum=False), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    owner: Mapped["UserProfile | None"] = relationship("UserProfile", foreign_keys=[owner_user_id])

    blinds: Mapped[list["QuoteBlind"]] = relationship(
        back_populates="quote", cascade="all, delete-orphan", order_by="QuoteBlind.sort_order"
    )
    bom_items: Mapped[list["QuoteBomItem"]] = relationship(
        back_populates="quote", cascade="all, delete-orphan"
    )
    service_items: Mapped[list["QuoteServiceItem"]] = relationship(
        back_populates="quote", cascade="all, delete-orphan", order_by="QuoteServiceItem.sort_order"
    )
    override_logs: Mapped[list["QuoteOverrideLog"]] = relationship(
        back_populates="quote", cascade="all, delete-orphan"
    )
    pdfs: Mapped[list["QuotePdf"]] = relationship(back_populates="quote")


class QuoteBlind(Base):
    __tablename__ = "quote_blinds"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    quote_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("quotes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    sort_order: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    room_label: Mapped[str | None] = mapped_column(Text)
    product_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("products.id"))
    product_code_snapshot: Mapped[str | None] = mapped_column(String(32))
    material_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("materials.id"), nullable=True)
    manual_material_override: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_service_item: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    custom_description: Mapped[str | None] = mapped_column(Text, nullable=True)
    include_fabric: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_courtesy: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    internal_code_snapshot: Mapped[str] = mapped_column(String(32), nullable=False)
    fabric_name_snapshot: Mapped[str] = mapped_column(Text, nullable=False)
    width_cm: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)
    height_cm: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)
    clearance_top_cm: Mapped[Decimal] = mapped_column(
        Numeric(6, 2), nullable=False, default=Decimal("10.00")
    )
    clearance_bottom_cm: Mapped[Decimal] = mapped_column(
        Numeric(6, 2), nullable=False, default=Decimal("10.00")
    )
    clearance_left_cm: Mapped[Decimal] = mapped_column(
        Numeric(6, 2), nullable=False, default=Decimal("10.00")
    )
    clearance_right_cm: Mapped[Decimal] = mapped_column(
        Numeric(6, 2), nullable=False, default=Decimal("10.00")
    )
    clearance_overrides: Mapped[list] = mapped_column(JSONBVariant, nullable=False, default=list)
    tube_allowance_cm: Mapped[Decimal] = mapped_column(
        Numeric(6, 2), nullable=False, default=Decimal("30.00")
    )
    effective_width_cm: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)
    effective_drop_cm: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)
    selected_roll_width_cm: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)
    is_rotated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    calculated_lienzos: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    applied_lienzos: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    lienzo_override_reason: Mapped[str | None] = mapped_column(Text)
    fabric_linear_meters: Mapped[Decimal] = mapped_column(Numeric(10, 4), nullable=False)
    fabric_unit_price_snapshot: Mapped[Decimal] = mapped_column(Numeric(12, 4), nullable=False)
    stale_price_warning: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    bom_template_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("bom_templates.id"))
    fabric_cost: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    hardware_cost: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    unit_net_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    quantity: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=1)
    line_total_net: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    price_per_m2: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    warnings: Mapped[list] = mapped_column(JSONBVariant, nullable=False, default=list)

    quote: Mapped["Quote"] = relationship(back_populates="blinds")


class QuoteBomItem(Base):
    __tablename__ = "quote_bom_items"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    quote_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("quotes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    quote_blind_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("quote_blinds.id", ondelete="CASCADE"), nullable=False, index=True
    )
    material_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("materials.id"), nullable=True)
    is_custom_item: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    internal_code_snapshot: Mapped[str] = mapped_column(String(32), nullable=False)
    material_name_snapshot: Mapped[str] = mapped_column(Text, nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Numeric(10, 4), nullable=False)
    unit_of_measure: Mapped[str] = mapped_column(String(20), nullable=False)
    unit_price_snapshot: Mapped[Decimal] = mapped_column(Numeric(12, 4), nullable=False)
    manual_unit_price: Mapped[Decimal | None] = mapped_column(Numeric(12, 4), nullable=True)
    stale_price_warning: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    line_cost: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    is_manual_edit: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    override_reason: Mapped[str | None] = mapped_column(Text)

    quote: Mapped["Quote"] = relationship(back_populates="bom_items")


class QuoteServiceItem(Base):
    __tablename__ = "quote_service_items"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    quote_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("quotes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    material_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("materials.id"))
    code_snapshot: Mapped[str] = mapped_column(String(32), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("1"))
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    line_total: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    is_courtesy: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    sort_order: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)

    quote: Mapped["Quote"] = relationship(back_populates="service_items")


class QuoteOverrideLog(Base):
    __tablename__ = "quote_override_logs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    quote_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("quotes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    target_type: Mapped[OverrideTargetType] = mapped_column(
        SAEnum(OverrideTargetType, name="override_target_type", native_enum=False), nullable=False
    )
    target_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    field_name: Mapped[str] = mapped_column(String(64), nullable=False)
    calculated_value: Mapped[str] = mapped_column(Text, nullable=False)
    overridden_value: Mapped[str] = mapped_column(Text, nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    overridden_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("user_profiles.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    quote: Mapped["Quote"] = relationship(back_populates="override_logs")


class QuotePdf(Base):
    __tablename__ = "quote_pdfs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    quote_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("quotes.id"), nullable=False, index=True)
    folio_display_snapshot: Mapped[str] = mapped_column(String(36), nullable=False)
    storage_provider: Mapped[str] = mapped_column(String(32), nullable=False, default="LOCAL_DISK")
    storage_path: Mapped[str] = mapped_column(Text, nullable=False)
    source_type: Mapped[PdfSourceType] = mapped_column(
        SAEnum(PdfSourceType, name="pdf_source_type", native_enum=False), nullable=False
    )
    file_size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    override_confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("user_profiles.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    quote: Mapped["Quote"] = relationship(back_populates="pdfs")
