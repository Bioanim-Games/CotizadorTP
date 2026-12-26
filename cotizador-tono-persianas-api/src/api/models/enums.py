"""Domain enums shared across SQLAlchemy models and Pydantic schemas."""

from enum import StrEnum


class UserRole(StrEnum):
    OWNER = "owner"
    ADMIN = "admin"
    OPERATOR = "operator"


class MaterialType(StrEnum):
    FABRIC = "FABRIC"
    HARDWARE = "HARDWARE"
    CONSUMABLE = "CONSUMABLE"
    SERVICE = "SERVICE"
    REPAIR = "REPAIR"


class CatalogKind(StrEnum):
    PRODUCT = "PRODUCT"
    SERVICE = "SERVICE"


class StockMovementType(StrEnum):
    IN = "IN"
    OUT = "OUT"
    ADJUSTMENT = "ADJUSTMENT"
    PURCHASE = "PURCHASE"
    QUOTE_CONSUMPTION = "QUOTE_CONSUMPTION"


class PurchaseItemKind(StrEnum):
    MATERIAL = "MATERIAL"
    TOOL = "TOOL"


class ToolStatus(StrEnum):
    FUNCTIONAL = "FUNCTIONAL"
    AVAILABLE = "AVAILABLE"
    IN_USE = "IN_USE"
    MAINTENANCE_CLOSE = "MAINTENANCE_CLOSE"
    MAINTENANCE_NEEDED = "MAINTENANCE_NEEDED"
    MAINTENANCE_PAST_DUE = "MAINTENANCE_PAST_DUE"
    MAINTENANCE = "MAINTENANCE"
    REPAIR_NEEDED = "REPAIR_NEEDED"
    AT_REPAIR = "AT_REPAIR"
    UNOPERATIONAL = "UNOPERATIONAL"
    LOST = "LOST"
    SOLD = "SOLD"
    TRASHED = "TRASHED"


class ToolCustodyAction(StrEnum):
    CHECK_OUT = "CHECK_OUT"
    CHECK_IN = "CHECK_IN"
    MAINTENANCE = "MAINTENANCE"
    LOST = "LOST"
    STATUS_CHANGE = "STATUS_CHANGE"


class BomCalcRule(StrEnum):
    PER_BLIND = "PER_BLIND"
    PER_LINEAR_METER_WIDTH = "PER_LINEAR_METER_WIDTH"
    PER_LINEAR_METER_HEIGHT = "PER_LINEAR_METER_HEIGHT"
    PER_LIENZO = "PER_LIENZO"
    FIXED = "FIXED"


class QuoteStatus(StrEnum):
    BORRADOR = "BORRADOR"
    ENVIADA = "ENVIADA"
    VENDIDA = "VENDIDA"
    CANCELADA = "CANCELADA"


class DiscountType(StrEnum):
    NONE = "NONE"
    PERCENT = "PERCENT"
    FIXED = "FIXED"


class OverrideTargetType(StrEnum):
    QUOTE = "QUOTE"
    BLIND = "BLIND"
    BOM_ITEM = "BOM_ITEM"


class PdfSourceType(StrEnum):
    SERVER_WEASYPRINT = "SERVER_WEASYPRINT"
    PWA_FALLBACK = "PWA_FALLBACK"
