"""SQLAlchemy ORM models for catalog, roll widths, purchases, inventory, and tools."""

from datetime import datetime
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
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from api.core.database import Base
from api.models.core import utcnow
from api.models.enums import (
    CatalogKind,
    MaterialType,
    PurchaseItemKind,
    StockMovementType,
    ToolCustodyAction,
    ToolStatus,
)


class FabricCategory(Base):
    __tablename__ = "fabric_categories"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    display_order: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)


class FinalProduct(Base):
    """Layer 1: Finished product / Persiana code shown on customer quote (e.g., SENT02, ROLT06)."""

    __tablename__ = "products"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    product_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    product_type: Mapped[str] = mapped_column(Text, nullable=False)
    catalog_kind: Mapped[CatalogKind] = mapped_column(
        SAEnum(CatalogKind, name="catalog_kind", native_enum=False),
        nullable=False,
        default=CatalogKind.PRODUCT,
    )
    fabric_category_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("fabric_categories.id"))
    default_bom_template_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("bom_templates.id"))
    is_rotatable: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    notes: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class Material(Base):
    __tablename__ = "materials"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    internal_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    material_type: Mapped[MaterialType] = mapped_column(
        SAEnum(MaterialType, name="material_type", native_enum=False), nullable=False
    )
    fabric_category_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("fabric_categories.id")
    )
    product_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("products.id"), index=True)
    roll_width_cm: Mapped[Decimal | None] = mapped_column(Numeric(7, 2))
    product_type: Mapped[str | None] = mapped_column(Text)
    model: Mapped[str | None] = mapped_column(Text)
    color_variant: Mapped[str | None] = mapped_column(Text)
    supplier_name: Mapped[str | None] = mapped_column(Text)
    pack_unit_of_measure: Mapped[str] = mapped_column(String(20), nullable=False, default="pza")
    pack_yield: Mapped[Decimal] = mapped_column(
        Numeric(10, 4), nullable=False, default=Decimal("1.0000")
    )
    base_unit_of_measure: Mapped[str] = mapped_column(String(20), nullable=False, default="pza")
    is_rotatable: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    max_width_cm: Mapped[Decimal | None] = mapped_column(Numeric(7, 2))
    max_height_cm: Mapped[Decimal | None] = mapped_column(Numeric(7, 2))
    max_area_m2: Mapped[Decimal | None] = mapped_column(Numeric(7, 2))
    min_width_cm: Mapped[Decimal | None] = mapped_column(Numeric(7, 2))
    min_height_cm: Mapped[Decimal | None] = mapped_column(Numeric(7, 2))
    current_stock: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False, default=Decimal("0"))
    min_stock_alert: Mapped[Decimal] = mapped_column(
        Numeric(12, 3), nullable=False, default=Decimal("0")
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    notes: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    roll_widths: Mapped[list["MaterialRollWidth"]] = relationship(
        back_populates="material", cascade="all, delete-orphan", order_by="MaterialRollWidth.display_order"
    )


class MaterialRollWidth(Base):
    __tablename__ = "material_roll_widths"
    __table_args__ = (UniqueConstraint("material_id", "roll_width_cm", name="uq_material_roll_width"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    material_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("materials.id", ondelete="CASCADE"), nullable=False, index=True
    )
    roll_width_cm: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    display_order: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)

    material: Mapped["Material"] = relationship(back_populates="roll_widths")


class Supplier(Base):
    """Master catalog of material/tool providers and their 3-letter short code (e.g., MAX, BDM)."""

    __tablename__ = "suppliers"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(8), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    phone: Mapped[str | None] = mapped_column(String(40))
    email: Mapped[str | None] = mapped_column(Text)
    notes: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class CodeChangeLog(Base):
    """Immutable audit trail of renamed supplier/material/product/tool codes (VENDIDA quotes remain frozen)."""

    __tablename__ = "code_change_logs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    entity_type: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    entity_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False, index=True)
    old_code: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    new_code: Mapped[str] = mapped_column(String(64), nullable=False)
    reason: Mapped[str | None] = mapped_column(Text)
    changed_by: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("user_profiles.id"))
    changed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class PurchaseRecord(Base):
    __tablename__ = "purchase_records"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    item_kind: Mapped[PurchaseItemKind] = mapped_column(
        SAEnum(PurchaseItemKind, name="purchase_item_kind", native_enum=False),
        nullable=False,
        default=PurchaseItemKind.MATERIAL,
    )
    material_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("materials.id"), nullable=True, index=True
    )
    tool_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("tools.id"), nullable=True, index=True
    )
    internal_code_snapshot: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    item_description_snapshot: Mapped[str | None] = mapped_column(Text)
    supplier_name: Mapped[str] = mapped_column(Text, nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    unit_price_sin_iva: Mapped[Decimal] = mapped_column(Numeric(12, 4), nullable=False)
    unit_price_con_iva: Mapped[Decimal | None] = mapped_column(Numeric(12, 4))
    base_unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 4), nullable=False)
    currency_code: Mapped[str] = mapped_column(String(3), nullable=False, default="MXN")
    purchased_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    invoice_ref: Mapped[str | None] = mapped_column(Text)
    notes: Mapped[str | None] = mapped_column(Text)
    row_fingerprint: Mapped[str | None] = mapped_column(String(64), unique=True)
    recorded_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("user_profiles.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class InventoryMovement(Base):
    __tablename__ = "inventory_movements"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    material_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("materials.id"), nullable=False, index=True
    )
    movement_type: Mapped[StockMovementType] = mapped_column(
        SAEnum(StockMovementType, name="stock_movement_type", native_enum=False), nullable=False
    )
    quantity_delta: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    stock_after: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    reference_type: Mapped[str | None] = mapped_column(String(32))
    reference_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    performed_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("user_profiles.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class Tool(Base):
    __tablename__ = "tools"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    serial_number: Mapped[str | None] = mapped_column(Text)
    status: Mapped[ToolStatus] = mapped_column(
        SAEnum(ToolStatus, name="tool_status", native_enum=False),
        nullable=False,
        default=ToolStatus.AVAILABLE,
    )
    current_custodian_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("user_profiles.id"))
    condition_notes: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class ToolCustodyLog(Base):
    __tablename__ = "tool_custody_logs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    tool_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("tools.id"), nullable=False, index=True)
    custodian_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("user_profiles.id"))
    action: Mapped[ToolCustodyAction] = mapped_column(
        SAEnum(ToolCustodyAction, name="tool_custody_action", native_enum=False), nullable=False
    )
    condition_notes: Mapped[str | None] = mapped_column(Text)
    performed_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("user_profiles.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
