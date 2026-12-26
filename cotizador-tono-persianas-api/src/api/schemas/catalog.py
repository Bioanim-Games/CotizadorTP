"""Pydantic v2 schemas for catalog, roll widths, purchases, effective pricing, inventory, and tools."""

from datetime import datetime
from decimal import Decimal
import uuid

from pydantic import BaseModel, ConfigDict, Field

from api.models.enums import (
    CatalogKind,
    MaterialType,
    PurchaseItemKind,
    StockMovementType,
    ToolCustodyAction,
    ToolStatus,
)


class FabricCategoryCreate(BaseModel):
    code: str = Field(..., min_length=1, max_length=32)
    name: str = Field(..., min_length=1)
    display_order: int = 0


class FabricCategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    code: str
    name: str
    is_active: bool
    display_order: int


class FinalProductCreate(BaseModel):
    product_code: str = Field(..., min_length=1, max_length=32)
    name: str = Field(..., min_length=1)
    product_type: str = Field(..., min_length=1)
    catalog_kind: CatalogKind = CatalogKind.PRODUCT
    fabric_category_id: uuid.UUID | None = None
    default_bom_template_id: uuid.UUID | None = None
    is_rotatable: bool = False
    notes: str | None = None


class FinalProductUpdate(BaseModel):
    product_code: str | None = Field(default=None, min_length=1, max_length=32)
    name: str | None = Field(default=None, min_length=1)
    product_type: str | None = Field(default=None, min_length=1)
    catalog_kind: CatalogKind | None = None
    fabric_category_id: uuid.UUID | None = None
    default_bom_template_id: uuid.UUID | None = None
    is_rotatable: bool | None = None
    is_active: bool | None = None
    notes: str | None = None


class FinalProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    product_code: str
    name: str
    product_type: str
    catalog_kind: CatalogKind = CatalogKind.PRODUCT
    fabric_category_id: uuid.UUID | None
    default_bom_template_id: uuid.UUID | None
    is_rotatable: bool
    is_active: bool
    notes: str | None


class RollWidthCreate(BaseModel):
    roll_width_cm: Decimal = Field(..., gt=0)
    display_order: int = 0


class RollWidthOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    material_id: uuid.UUID
    roll_width_cm: Decimal
    is_active: bool
    display_order: int


class MaterialCreate(BaseModel):
    internal_code: str = Field(..., min_length=1, max_length=32)
    name: str = Field(..., min_length=1)
    material_type: MaterialType
    fabric_category_id: uuid.UUID | None = None
    product_id: uuid.UUID | None = None
    roll_width_cm: Decimal | None = Field(default=None, gt=0)
    product_type: str | None = None
    model: str | None = None
    color_variant: str | None = None
    supplier_name: str | None = None
    pack_unit_of_measure: str = "pza"
    pack_yield: Decimal = Field(default=Decimal("1.0000"), gt=0)
    base_unit_of_measure: str = "pza"
    is_rotatable: bool = False
    max_width_cm: Decimal | None = Field(default=None, gt=0)
    max_height_cm: Decimal | None = Field(default=None, gt=0)
    max_area_m2: Decimal | None = Field(default=None, gt=0)
    min_width_cm: Decimal | None = Field(default=None, ge=0)
    min_height_cm: Decimal | None = Field(default=None, ge=0)
    current_stock: Decimal = Decimal("0")
    min_stock_alert: Decimal = Decimal("0")
    notes: str | None = None
    roll_widths_cm: list[Decimal] = []


class MaterialUpdate(BaseModel):
    internal_code: str | None = Field(default=None, min_length=1, max_length=32)
    name: str | None = None
    fabric_category_id: uuid.UUID | None = None
    product_type: str | None = None
    model: str | None = None
    color_variant: str | None = None
    supplier_name: str | None = None
    pack_unit_of_measure: str | None = None
    pack_yield: Decimal | None = Field(default=None, gt=0)
    base_unit_of_measure: str | None = None
    is_rotatable: bool | None = None
    max_width_cm: Decimal | None = Field(default=None, gt=0)
    max_height_cm: Decimal | None = Field(default=None, gt=0)
    max_area_m2: Decimal | None = Field(default=None, gt=0)
    min_stock_alert: Decimal | None = None
    is_active: bool | None = None
    notes: str | None = None


class SiblingSizePriceRef(BaseModel):
    material_id: uuid.UUID
    internal_code: str
    material_name: str
    roll_width_cm: Decimal | None = None
    recent_max_base_unit_price: Decimal
    last_purchased_at: datetime
    suggestion_message: str


class EffectivePriceOut(BaseModel):
    material_id: uuid.UUID
    internal_code: str
    effective_unit_price: Decimal
    effective_base_unit_price: Decimal
    purchases_6m_count: int
    last_purchased_at: datetime | None
    stale_price_warning: bool
    warning_message: str | None = None
    price_source: str
    sibling_size_suggestion: SiblingSizePriceRef | None = None


class MaterialOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    internal_code: str
    name: str
    material_type: MaterialType
    fabric_category_id: uuid.UUID | None
    product_id: uuid.UUID | None = None
    roll_width_cm: Decimal | None = None
    product_type: str | None
    model: str | None
    color_variant: str | None
    supplier_name: str | None = None
    pack_unit_of_measure: str
    pack_yield: Decimal
    base_unit_of_measure: str
    is_rotatable: bool
    max_width_cm: Decimal | None
    max_height_cm: Decimal | None
    max_area_m2: Decimal | None
    current_stock: Decimal
    min_stock_alert: Decimal
    is_active: bool
    notes: str | None
    roll_widths: list[RollWidthOut] = []
    effective_price: EffectivePriceOut | None = None


class SupplierCreate(BaseModel):
    code: str = Field(..., min_length=2, max_length=8)
    name: str = Field(..., min_length=2)
    phone: str | None = None
    email: str | None = None
    notes: str | None = None


class SupplierUpdate(BaseModel):
    code: str | None = Field(default=None, min_length=2, max_length=8)
    name: str | None = Field(default=None, min_length=2)
    phone: str | None = None
    email: str | None = None
    notes: str | None = None
    is_active: bool | None = None


class SupplierOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    code: str
    name: str
    phone: str | None
    email: str | None
    notes: str | None
    is_active: bool


class CodeChangeLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    entity_type: str
    entity_id: uuid.UUID
    old_code: str
    new_code: str
    reason: str | None
    changed_by: uuid.UUID | None
    changed_at: datetime


class InlineMaterialCreate(BaseModel):
    internal_code: str = Field(..., min_length=1, max_length=32)
    name: str = Field(..., min_length=2)
    material_type: MaterialType = MaterialType.HARDWARE
    product_id: uuid.UUID | None = None
    model: str | None = None
    color_variant: str | None = None
    pack_unit_of_measure: str = "pza"
    pack_yield: Decimal = Field(default=Decimal("1.0000"), gt=0)
    base_unit_of_measure: str = "pza"
    roll_width_cm: Decimal | None = Field(default=None, gt=0)
    is_rotatable: bool = False


class InlineToolCreate(BaseModel):
    code: str = Field(..., min_length=1, max_length=32)
    name: str = Field(..., min_length=2)
    serial_number: str | None = None
    condition_notes: str | None = None


class PurchaseCreate(BaseModel):
    item_kind: PurchaseItemKind = PurchaseItemKind.MATERIAL
    material_id: uuid.UUID | None = None
    tool_id: uuid.UUID | None = None
    new_material: InlineMaterialCreate | None = None
    new_tool: InlineToolCreate | None = None
    supplier_name: str = Field(..., min_length=1)
    quantity: Decimal = Field(..., gt=0)
    unit_price_sin_iva: Decimal = Field(..., ge=0)
    unit_price_con_iva: Decimal | None = Field(default=None, ge=0)
    currency_code: str = Field(default="MXN", min_length=3, max_length=3)
    purchased_at: datetime
    invoice_ref: str | None = None
    notes: str | None = None


class PurchaseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    item_kind: PurchaseItemKind = PurchaseItemKind.MATERIAL
    material_id: uuid.UUID | None = None
    tool_id: uuid.UUID | None = None
    internal_code_snapshot: str
    item_description_snapshot: str | None = None
    supplier_name: str
    quantity: Decimal
    unit_price_sin_iva: Decimal
    unit_price_con_iva: Decimal | None
    base_unit_price: Decimal
    currency_code: str
    purchased_at: datetime
    invoice_ref: str | None
    notes: str | None
    created_at: datetime


class InventoryMovementCreate(BaseModel):
    material_id: uuid.UUID
    movement_type: StockMovementType
    quantity_delta: Decimal
    reason: str = Field(..., min_length=3)


class InventoryMovementOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    material_id: uuid.UUID
    movement_type: StockMovementType
    quantity_delta: Decimal
    stock_after: Decimal
    reference_type: str | None
    reason: str
    performed_by: uuid.UUID
    created_at: datetime


class ToolCreate(BaseModel):
    code: str = Field(..., min_length=1, max_length=32)
    name: str = Field(..., min_length=1)
    serial_number: str | None = None
    condition_notes: str | None = None


class ToolCustodyCreate(BaseModel):
    action: ToolCustodyAction
    custodian_id: uuid.UUID | None = None
    condition_notes: str | None = None


class ToolStatusUpdate(BaseModel):
    status: ToolStatus
    custodian_id: uuid.UUID | None = None
    condition_notes: str | None = None


class ToolCustodyLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    tool_id: uuid.UUID
    custodian_id: uuid.UUID | None
    action: ToolCustodyAction
    condition_notes: str | None
    performed_by: uuid.UUID
    created_at: datetime


class ToolOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    code: str
    name: str
    serial_number: str | None
    status: ToolStatus
    current_custodian_id: uuid.UUID | None
    condition_notes: str | None
    is_active: bool
    updated_at: datetime
