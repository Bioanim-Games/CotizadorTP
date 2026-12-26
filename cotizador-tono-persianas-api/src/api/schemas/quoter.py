"""Pydantic v2 schemas for BOM templates, Modo Rápido, quotes, overrides, and PDF export."""

from datetime import datetime
from decimal import Decimal
import uuid

from pydantic import BaseModel, ConfigDict, Field

from api.models.enums import (
    BomCalcRule,
    CatalogKind,
    DiscountType,
    OverrideTargetType,
    PdfSourceType,
    QuoteStatus,
)


class BomTemplateItemIn(BaseModel):
    material_id: uuid.UUID
    calc_rule: BomCalcRule
    quantity_factor: Decimal = Field(default=Decimal("1.0000"), gt=0)
    is_required: bool = True
    sort_order: int = 0


class BomTemplateItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    material_id: uuid.UUID
    calc_rule: BomCalcRule
    quantity_factor: Decimal
    is_required: bool
    sort_order: int


class BomTemplateCreate(BaseModel):
    code: str = Field(..., min_length=2, max_length=64)
    name: str = Field(..., min_length=2)
    catalog_kind: CatalogKind = CatalogKind.PRODUCT
    fabric_category_id: uuid.UUID | None = None
    is_master: bool = True
    parent_template_id: uuid.UUID | None = None
    items: list[BomTemplateItemIn] = []


class BomTemplateUpdate(BaseModel):
    name: str | None = None
    catalog_kind: CatalogKind | None = None
    is_active: bool | None = None
    items: list[BomTemplateItemIn] | None = None


class BomTemplateOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    code: str
    name: str
    catalog_kind: CatalogKind = CatalogKind.PRODUCT
    fabric_category_id: uuid.UUID | None
    is_master: bool
    parent_template_id: uuid.UUID | None
    is_active: bool
    items: list[BomTemplateItemOut] = []


class ClearanceOverrideIn(BaseModel):
    side: str = Field(..., pattern="^(top|bottom|left|right)$")
    applied_cm: Decimal = Field(..., ge=0)
    reason: str = Field(..., min_length=3)


class QuoteBomOverrideIn(BaseModel):
    material_id: uuid.UUID | None = None
    custom_name: str | None = None
    custom_unit: str | None = "pza"
    quantity: Decimal = Field(..., gt=0)
    manual_unit_price: Decimal | None = Field(default=None, ge=0)
    override_reason: str | None = None
    is_manual_edit: bool = True


class QuoteBlindIn(BaseModel):
    room_label: str | None = None
    product_id: uuid.UUID | None = None
    is_service_item: bool = False
    custom_description: str | None = None
    model: str | None = None
    color_variant: str | None = None
    material_id: uuid.UUID | None = None
    manual_material_override: bool = False
    include_fabric: bool = True
    is_courtesy: bool = False
    courtesy_reason: str | None = None
    width_cm: Decimal = Field(default=Decimal("0"), ge=0)
    height_cm: Decimal = Field(default=Decimal("0"), ge=0)
    clearance_top_cm: Decimal | None = Field(default=None, ge=0)
    clearance_bottom_cm: Decimal | None = Field(default=None, ge=0)
    clearance_left_cm: Decimal | None = Field(default=None, ge=0)
    clearance_right_cm: Decimal | None = Field(default=None, ge=0)
    clearance_overrides: list[ClearanceOverrideIn] = []
    manual_lienzos: int | None = Field(default=None, ge=1)
    lienzo_override_reason: str | None = None
    bom_template_id: uuid.UUID | None = None
    bom_items_override: list[QuoteBomOverrideIn] | None = None
    manual_unit_net_price: Decimal | None = Field(default=None, ge=0)
    price_override_reason: str | None = None
    quantity: int = Field(default=1, ge=1)


class QuoteServiceItemIn(BaseModel):
    material_id: uuid.UUID | None = None
    code_snapshot: str = Field(..., min_length=1, max_length=32)
    description: str = Field(..., min_length=2)
    quantity: Decimal = Field(default=Decimal("1"), gt=0)
    unit_price: Decimal = Field(..., ge=0)
    is_courtesy: bool = False


class QuoteUpsertIn(BaseModel):
    folio_base: str | None = Field(default=None, max_length=64)
    client_id: uuid.UUID | None = None
    client_name_snapshot: str = Field(..., min_length=2)
    client_address_snapshot: str | None = None
    client_phone_snapshot: str | None = None
    currency_code: str | None = Field(default=None, min_length=3, max_length=3)
    currency_suffix: str | None = None
    tax_enabled: bool | None = None
    tax_label: str | None = None
    tax_rate: Decimal | None = Field(default=None, ge=0, le=1)
    markup_multiplier: Decimal | None = Field(default=None, gt=0)
    markup_override_reason: str | None = None
    discount_code: str | None = None
    discount_label: str | None = None
    discount_type: DiscountType = DiscountType.NONE
    discount_value: Decimal = Field(default=Decimal("0"), ge=0)
    manual_total_amount: Decimal | None = Field(default=None, ge=0)
    total_override_reason: str | None = None
    observations: str | None = None
    blinds: list[QuoteBlindIn] = []
    service_items: list[QuoteServiceItemIn] = []


class QuickQuoteRequest(BaseModel):
    approx_width_cm: Decimal = Field(..., gt=0)
    approx_height_cm: Decimal = Field(..., gt=0)
    fabric_category_id: uuid.UUID | None = None
    product_id: uuid.UUID | None = None
    model: str | None = None
    color_variant: str | None = None
    manual_lienzos: int | None = Field(default=None, ge=1)
    allow_rotation: bool = True
    bom_template_id: uuid.UUID | None = None
    bom_items_override: list[QuoteBomOverrideIn] | None = None


class QuickQuoteVariantOut(BaseModel):
    model: str
    color_variant: str | None = None
    fabric_sku: str
    roll_width_cm: Decimal
    calculated_lienzos: int = 1
    applied_lienzos: int = 1
    is_rotated: bool = False
    can_rotate: bool = False
    fabric_linear_meters: Decimal = Decimal("0")
    unit_net_price: Decimal
    unit_total_with_tax: Decimal
    fabric_cost: Decimal
    hardware_cost: Decimal
    stale_price_warning: bool
    warnings: list[str] = []


class QuickQuoteResponse(BaseModel):
    currency_code: str
    currency_suffix: str
    min_estimated_total: Decimal
    max_estimated_total: Decimal
    tax_included_in_range: bool
    tax_label: str
    tax_rate: Decimal
    evaluated_fabrics_count: int
    has_stale_prices: bool
    warnings: list[str] = []
    variants: list[QuickQuoteVariantOut] = []


class QuoteTransitionRequest(BaseModel):
    target_status: QuoteStatus


class QuoteOwnerReassignRequest(BaseModel):
    owner_user_id: uuid.UUID


class QuotePdfRequest(BaseModel):
    confirm_manual_overrides: bool = False


class QuoteOverrideLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    target_type: OverrideTargetType
    field_name: str
    calculated_value: str
    overridden_value: str
    reason: str
    created_at: datetime


class QuotePdfOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    folio_display_snapshot: str
    storage_provider: str
    source_type: PdfSourceType
    file_size_bytes: int
    sha256_hash: str
    override_confirmed_at: datetime | None
    created_at: datetime


class QuoteYearlyStatsOut(BaseModel):
    year: int
    total: int
    borrador: int
    enviada: int
    vendida: int
    cancelada: int


class RepairPatternInsumoOut(BaseModel):
    material_id: uuid.UUID | None = None
    internal_code: str
    name: str
    unit_of_measure: str
    avg_quantity: Decimal
    is_custom_item: bool = False


class RepairPatternGroupOut(BaseModel):
    pattern_key: str
    occurrences: int
    share_pct: float
    include_fabric: bool
    suggested_code_family: str
    suggested_template_prefix: str
    sample_descriptions: list[str] = []
    insumos: list[RepairPatternInsumoOut] = []


class RepairTopInsumoOut(BaseModel):
    material_id: uuid.UUID | None = None
    internal_code: str
    name: str
    occurrences: int
    share_pct: float
    is_custom_item: bool = False


class RepairPatternsResponseOut(BaseModel):
    total_rep_repairs: int
    unique_patterns_count: int
    patterns: list[RepairPatternGroupOut] = []
    top_insumos: list[RepairTopInsumoOut] = []
