"""Re-export all ORM models so SQLAlchemy metadata and Alembic discover every table."""

from api.models.catalog import (
    CodeChangeLog,
    FabricCategory,
    FinalProduct,
    InventoryMovement,
    Material,
    MaterialRollWidth,
    PurchaseRecord,
    Supplier,
    Tool,
    ToolCustodyLog,
)
from api.models.core import BusinessSettings, Client, PaymentInstallmentPlan, UserProfile
from api.models.imports import ImportAuditLog, ImportPreviewSession
from api.models.security import PasswordResetToken, SecurityAuditLog, SystemSecurityConfig
from api.models.quoter import (
    BomTemplate,
    BomTemplateItem,
    Quote,
    QuoteBlind,
    QuoteBomItem,
    QuoteOverrideLog,
    QuotePdf,
    QuoteServiceItem,
    QuoteYearCounter,
)

__all__ = [
    "BomTemplate",
    "BomTemplateItem",
    "BusinessSettings",
    "Client",
    "CodeChangeLog",
    "FabricCategory",
    "FinalProduct",
    "ImportAuditLog",
    "ImportPreviewSession",
    "InventoryMovement",
    "Material",
    "MaterialRollWidth",
    "PasswordResetToken",
    "PaymentInstallmentPlan",
    "PurchaseRecord",
    "Quote",
    "QuoteBlind",
    "QuoteBomItem",
    "QuoteOverrideLog",
    "QuotePdf",
    "QuoteServiceItem",
    "QuoteYearCounter",
    "SecurityAuditLog",
    "Supplier",
    "SystemSecurityConfig",
    "Tool",
    "ToolCustodyLog",
    "UserProfile",
]
