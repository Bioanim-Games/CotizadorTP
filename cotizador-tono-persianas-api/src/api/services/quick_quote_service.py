"""Modo Rápido estimator with editable insumos and exact per-model split variant pricing."""

from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from api.core.errors import AppError
from api.models.catalog import FinalProduct, Material
from api.models.enums import MaterialType
from api.schemas.quoter import QuickQuoteRequest, QuickQuoteResponse, QuickQuoteVariantOut
from api.services.bom_service import resolve_bom_for_blind
from api.services.cloth_sku_resolver import get_material_roll_widths
from api.services.fabric_layout_service import evaluate_single_blind_layout
from api.services.pricing_service import get_effective_prices_map
from api.services.seed_service import ensure_default_settings


def estimate_quick_quote(db: Session, payload: QuickQuoteRequest) -> QuickQuoteResponse:
    """Estimate exact per-model variations with optional edited insumos (Net + IVA totals)."""
    settings = ensure_default_settings(db)
    stmt = (
        select(Material)
        .options(selectinload(Material.roll_widths))
        .where(
            Material.material_type.in_([MaterialType.FABRIC, MaterialType.REPAIR]),
            Material.is_active.is_(True),
        )
    )
    default_tpl_id = payload.bom_template_id
    if payload.product_id is not None:
        stmt = stmt.where(Material.product_id == payload.product_id)
        prod = db.get(FinalProduct, payload.product_id)
        if default_tpl_id is None and prod is not None:
            default_tpl_id = prod.default_bom_template_id
    elif payload.fabric_category_id is not None:
        stmt = stmt.where(Material.fabric_category_id == payload.fabric_category_id)
    else:
        raise AppError(
            code="CATEGORY_OR_PRODUCT_REQUIRED",
            message="Selecciona un producto final o categoría de tela para estimar.",
            status_code=422,
        )

    fabrics = list(db.scalars(stmt).all())
    if payload.model and payload.model.strip():
        target_model = payload.model.strip().upper()
        matched = [f for f in fabrics if (f.model or "").strip().upper() == target_model]
        if matched:
            fabrics = matched

    if not fabrics:
        raise AppError(
            code="NO_FABRICS_IN_CATEGORY",
            message="No hay telas activas registradas para la selección.",
            status_code=404,
        )

    prices = get_effective_prices_map(db)
    totals: list[Decimal] = []
    warnings: list[str] = []
    has_stale = False
    best_by_model: dict[str, tuple[tuple, QuickQuoteVariantOut]] = {}

    for fab in fabrics:
        widths = get_material_roll_widths(fab)
        lay = evaluate_single_blind_layout(
            material=fab,
            roll_widths_cm=widths,
            width_cm=Decimal(payload.approx_width_cm),
            height_cm=Decimal(payload.approx_height_cm),
            top=None,
            bottom=None,
            left=None,
            right=None,
            clearance_overrides=[],
            manual_lienzos=payload.manual_lienzos,
            lienzo_override_reason=(
                "Estimación rápida con lienzos manuales" if payload.manual_lienzos is not None else None
            ),
            settings=settings,
        )
        pinfo = prices.get(fab.id)
        f_price = pinfo.effective_base_unit_price if pinfo else Decimal("0")
        f_stale = pinfo is None or pinfo.stale_price_warning
        if f_stale:
            has_stale = True
            if pinfo and pinfo.warning_message and pinfo.warning_message not in warnings:
                warnings.append(pinfo.warning_message)

        _, bom_lines, _ = resolve_bom_for_blind(
            db, lay, fab.fabric_category_id, default_tpl_id, payload.bom_items_override, prices
        )
        fabric_cost = (lay.fabric_linear_meters * f_price).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        hw_cost = sum((line.line_cost for line in bom_lines), Decimal("0.00")).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        net_price = ((fabric_cost + hw_cost) * Decimal(settings.default_markup_multiplier)).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        total_with_tax = (
            (net_price * (Decimal("1") + Decimal(settings.default_tax_rate))).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            if settings.default_tax_enabled
            else net_price
        )
        totals.append(total_with_tax)
        for w in lay.warnings:
            if w not in warnings:
                warnings.append(w)

        model_key = (fab.model or fab.name or fab.internal_code).strip()
        stale_rank = 1 if f_stale else 0
        rank = (lay.applied_lienzos, lay.fabric_linear_meters, lay.selected_roll_width_cm, stale_rank, total_with_tax)
        variant = QuickQuoteVariantOut(
            model=model_key,
            color_variant=fab.color_variant,
            fabric_sku=fab.internal_code,
            roll_width_cm=lay.selected_roll_width_cm,
            applied_lienzos=lay.applied_lienzos,
            unit_net_price=net_price,
            unit_total_with_tax=total_with_tax,
            fabric_cost=fabric_cost,
            hardware_cost=hw_cost,
            stale_price_warning=f_stale or any(bl.stale_price_warning for bl in bom_lines),
        )
        if model_key not in best_by_model or rank < best_by_model[model_key][0]:
            best_by_model[model_key] = (rank, variant)

    variants = sorted((v for _, v in best_by_model.values()), key=lambda x: x.model.lower())

    return QuickQuoteResponse(
        currency_code=settings.default_currency_code,
        currency_suffix=settings.default_currency_suffix,
        min_estimated_total=min(totals),
        max_estimated_total=max(totals),
        tax_included_in_range=settings.default_tax_enabled,
        tax_label=settings.default_tax_label,
        tax_rate=Decimal(settings.default_tax_rate),
        evaluated_fabrics_count=len(fabrics),
        has_stale_prices=has_stale,
        warnings=warnings,
        variants=variants,
    )
