"""Pydantic v2 schemas for auth, settings, installment plans, and clients."""

from datetime import datetime
from decimal import Decimal
import uuid

from pydantic import BaseModel, ConfigDict, Field

from api.models.enums import UserRole


class UserProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    full_name: str
    role: UserRole
    operator_code: str = "OP"
    is_active: bool
    has_password: bool = False
    must_change_password: bool = False
    totp_enabled: bool = False
    last_login_at: datetime | None = None


class InstallmentPlanOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    months: int
    label: str
    commission_rate: Decimal
    is_active: bool
    display_order: int


class InstallmentPlanUpsert(BaseModel):
    months: int = Field(..., gt=0)
    label: str = Field(..., min_length=1)
    commission_rate: Decimal = Field(..., ge=0)
    is_active: bool = True
    display_order: int = 0


class BusinessSettingsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    brand_name: str
    slogan: str
    values_line: str
    default_markup_multiplier: Decimal
    default_currency_code: str
    default_currency_suffix: str
    default_tax_enabled: bool
    default_tax_label: str
    default_tax_rate: Decimal
    default_clearance_top_cm: Decimal
    default_clearance_bottom_cm: Decimal
    default_clearance_left_cm: Decimal
    default_clearance_right_cm: Decimal
    tube_allowance_cm: Decimal
    price_lookback_months: int
    commercial_terms: list[str]
    payment_methods: dict
    contact_info: dict
    default_observations: list[str]
    promo_banner_config: dict
    default_visit_service: dict = {}
    installment_plans: list[InstallmentPlanOut] = []


class BusinessSettingsUpdate(BaseModel):
    brand_name: str | None = None
    slogan: str | None = None
    values_line: str | None = None
    default_markup_multiplier: Decimal | None = Field(default=None, gt=0)
    default_currency_code: str | None = Field(default=None, min_length=3, max_length=3)
    default_currency_suffix: str | None = None
    default_tax_enabled: bool | None = None
    default_tax_label: str | None = None
    default_tax_rate: Decimal | None = Field(default=None, ge=0, le=1)
    default_clearance_top_cm: Decimal | None = Field(default=None, ge=0)
    default_clearance_bottom_cm: Decimal | None = Field(default=None, ge=0)
    default_clearance_left_cm: Decimal | None = Field(default=None, ge=0)
    default_clearance_right_cm: Decimal | None = Field(default=None, ge=0)
    tube_allowance_cm: Decimal | None = Field(default=None, ge=0)
    price_lookback_months: int | None = Field(default=None, ge=1)
    commercial_terms: list[str] | None = None
    payment_methods: dict | None = None
    contact_info: dict | None = None
    default_observations: list[str] | None = None
    promo_banner_config: dict | None = None
    default_visit_service: dict | None = None
    installment_plans: list[InstallmentPlanUpsert] | None = None


class ClientCreate(BaseModel):
    full_name: str = Field(..., min_length=2)
    phone: str | None = None
    email: str | None = None
    address: str | None = None
    notes: str | None = None


class ClientUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2)
    phone: str | None = None
    email: str | None = None
    address: str | None = None
    notes: str | None = None


class ClientOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    full_name: str
    phone: str | None
    email: str | None
    address: str | None
    notes: str | None
    created_at: datetime
