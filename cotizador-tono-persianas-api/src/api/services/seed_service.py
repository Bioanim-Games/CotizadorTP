"""Idempotent bootstrap seeding for Single Source of Truth settings and installment plans."""

from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from api.models.catalog import FabricCategory
from api.models.core import BusinessSettings, PaymentInstallmentPlan

DEFAULT_COMMERCIAL_TERMS = [
    "Se requiere el 50% del importe total, como anticipo",
    "Vigencia de cotización 30 días naturales",
    "Cotización expresada en Moneda Nacional",
    "Tiempo de entrega 4 días hábiles",
]

DEFAULT_PAYMENT_METHODS = {
    "cards_note": "Aceptamos tarjetas de crédito y débito",
    "clabe": "002320089155360271 CitiBanamex",
    "beneficiary": "Antonio Peimbertd Galindo",
    "rfc": "PEGA 791006 DT9",
}

DEFAULT_CONTACT_INFO = {
    "phone": "(33) 3377 3415",
    "email": "tpersianas@gmail.com",
    "facebook": "@tonopersianas",
    "instagram": "@tonopersianas",
    "address_line_1": "Misión del bosque #458",
    "address_line_2": "Zapopan, Jalisco, México",
}

DEFAULT_OBSERVATIONS = [
    "PA - PLANTA ALTA",
    "PB - PLANTA BAJA",
    "MEDIDA (ANCHO X ALTO)",
]

DEFAULT_INSTALLMENT_PLANS = [
    (3, "3 PAGOS*", Decimal("0.0942"), 1),
    (6, "6 PAGOS*", Decimal("0.1289"), 2),
    (9, "9 PAGOS*", Decimal("0.1566"), 3),
    (12, "12 PAGOS*", Decimal("0.1804"), 4),
]

DEFAULT_CATEGORIES = [
    ("SHEER", "Sheer Elegance", 1),
    ("ROLLER", "Enrollable / Roller", 2),
    ("BLACKOUT", "Blackout", 3),
    ("SCREEN", "Screen / Malla Solar", 4),
    ("CORTINA", "Cortina Tradicional", 5),
]


def ensure_default_settings(db: Session) -> BusinessSettings:
    settings = db.get(BusinessSettings, 1)
    if settings is None:
        settings = BusinessSettings(
            id=1,
            brand_name="Toño Persianas",
            slogan="Renovamos con satisfacción el ambiente de tu vida",
            values_line="HONESTIDAD - PROFESIONALISMO - CONFIANZA",
            default_markup_multiplier=Decimal("2.4500"),
            default_currency_code="MXN",
            default_currency_suffix="M.N.",
            default_tax_enabled=True,
            default_tax_label="IVA",
            default_tax_rate=Decimal("0.1600"),
            default_clearance_top_cm=Decimal("10.00"),
            default_clearance_bottom_cm=Decimal("10.00"),
            default_clearance_left_cm=Decimal("10.00"),
            default_clearance_right_cm=Decimal("10.00"),
            tube_allowance_cm=Decimal("30.00"),
            price_lookback_months=6,
            commercial_terms=DEFAULT_COMMERCIAL_TERMS,
            payment_methods=DEFAULT_PAYMENT_METHODS,
            contact_info=DEFAULT_CONTACT_INFO,
            default_observations=DEFAULT_OBSERVATIONS,
            promo_banner_config={"enabled": True, "text": "3 MESES SIN INTERÉS"},
            default_visit_service={
                "code": "VZ",
                "description": "VISITA PARA INSTALACIÓN (ZONA METROPOLITANA GDL)",
                "unit_price": 200.0,
                "auto_add": True,
            },
        )
        db.add(settings)
        db.flush()

    existing_months = set(db.scalars(select(PaymentInstallmentPlan.months)).all())
    for months, label, rate, order in DEFAULT_INSTALLMENT_PLANS:
        if months not in existing_months:
            db.add(
                PaymentInstallmentPlan(
                    months=months,
                    label=label,
                    commission_rate=rate,
                    is_active=True,
                    display_order=order,
                )
            )

    existing_cats = set(db.scalars(select(FabricCategory.code)).all())
    for code, name, order in DEFAULT_CATEGORIES:
        if code not in existing_cats:
            db.add(FabricCategory(code=code, name=name, is_active=True, display_order=order))

    db.commit()
    db.refresh(settings)
    return settings
