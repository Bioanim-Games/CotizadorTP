"""Authoritative quote calculator, clean product display naming, and collision-free Folio generator."""

from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
import secrets
from typing import Any
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from api.core.errors import AppError
from api.models.catalog import FinalProduct, Material
from api.models.core import PaymentInstallmentPlan
from api.models.enums import CatalogKind, DiscountType, MaterialType, OverrideTargetType
from api.schemas.quoter import QuoteUpsertIn
from api.services.bom_service import ResolvedBomLine, resolve_bom_for_blind
from api.services.cloth_sku_resolver import resolve_blind_cloth_sku
from api.services.fabric_layout_service import (
    BlindLayoutResult,
    evaluate_no_fabric_layout,
    optimize_multi_blind_layouts,
)
from api.services.pricing_service import get_effective_prices_map
from api.services.seed_service import ensure_default_settings

CROCKFORD_B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"


def _q2(val: Decimal) -> Decimal:
    return val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def generate_folio_base(now: datetime | None = None) -> tuple[str, int]:
    """Generate offline-safe collision-free folio prefix [YY]TP[MM]-[UNIQ4]."""
    dt = now or datetime.now(timezone.utc)
    uniq = "".join(secrets.choice(CROCKFORD_B32) for _ in range(4))
    return f"{dt.year % 100:02d}TP{dt.month:02d}-{uniq}", dt.year


def format_client_product_name(
    base_name: str,
    model: str | None = None,
    color_variant: str | None = None,
) -> str:
    """Format client-facing product label cleanly without repeating overlapping model/color words."""
    clean_base = " ".join((base_name or "").strip().split())
    result = clean_base
    upper_res = result.upper()

    mod = " ".join((model or "").strip().split())
    if mod and mod.upper() not in upper_res and mod.upper() not in {"ESTANDAR", "ESTÁNDAR"}:
        result = f"{result} {mod}" if result else mod
        upper_res = result.upper()

    col = " ".join((color_variant or "").strip().split())
    if col and col.upper() not in upper_res and col.upper() not in {"ESTANDAR", "ESTÁNDAR", "UNICO", "ÚNICO"}:
        result = f"{result} {col}" if result else col

    return result


def calculate_quote_preview(db: Session, payload: QuoteUpsertIn, as_of: datetime | None = None) -> dict[str, Any]:
    """Execute full authoritative quote math (Rules 1, 3–8, 12, 13 + Discount before Tax + Installments)."""
    settings = ensure_default_settings(db)
    plans = list(
        db.scalars(
            select(PaymentInstallmentPlan)
            .where(PaymentInstallmentPlan.is_active.is_(True))
            .order_by(PaymentInstallmentPlan.display_order)
        ).all()
    )

    currency_code = (payload.currency_code or settings.default_currency_code).upper()
    currency_suffix = payload.currency_suffix if payload.currency_suffix is not None else settings.default_currency_suffix
    tax_enabled = payload.tax_enabled if payload.tax_enabled is not None else settings.default_tax_enabled
    tax_label = payload.tax_label or settings.default_tax_label
    tax_rate = Decimal(payload.tax_rate) if payload.tax_rate is not None else Decimal(settings.default_tax_rate)
    markup = Decimal(payload.markup_multiplier) if payload.markup_multiplier is not None else Decimal(settings.default_markup_multiplier)

    override_logs: list[dict[str, Any]] = []
    if markup != Decimal(settings.default_markup_multiplier):
        override_logs.append(
            {
                "target_type": OverrideTargetType.QUOTE.value,
                "field_name": "markup_multiplier",
                "calculated_value": str(settings.default_markup_multiplier),
                "overridden_value": str(markup),
                "reason": (payload.markup_override_reason or "Multiplicador de utilidad modificado manualmente").strip(),
            }
        )

    all_prices = get_effective_prices_map(db, as_of=as_of)

    resolved_items: list[tuple[Material | None, FinalProduct | None]] = []
    layouts: list[BlindLayoutResult] = []
    roll_widths_by_mat: dict[uuid.UUID, list[Decimal]] = {}
    for b in payload.blinds:
        if b.include_fabric:
            mat, prod, lay, widths = resolve_blind_cloth_sku(db, b, settings, all_prices)
            resolved_items.append((mat, prod))
            roll_widths_by_mat[mat.id] = widths
            layouts.append(lay)
        else:
            prod = db.get(FinalProduct, b.product_id) if b.product_id else None
            lay = evaluate_no_fabric_layout(
                width_cm=Decimal(b.width_cm),
                height_cm=Decimal(b.height_cm),
                top=b.clearance_top_cm,
                bottom=b.clearance_bottom_cm,
                left=b.clearance_left_cm,
                right=b.clearance_right_cm,
                clearance_overrides=b.clearance_overrides,
                manual_lienzos=b.manual_lienzos,
                lienzo_override_reason=b.lienzo_override_reason,
                settings=settings,
            )
            resolved_items.append((None, prod))
            layouts.append(lay)

    optimized_meters, multi_blind_report = optimize_multi_blind_layouts(layouts, roll_widths_by_mat)

    calculated_blinds: list[dict[str, Any]] = []
    has_stale_prices = False
    total_blinds_count = 0
    blinds_subtotal = Decimal("0.00")

    for idx, (b_in, (mat, prod), lay) in enumerate(zip(payload.blinds, resolved_items, layouts, strict=True)):
        eff_meters = optimized_meters[idx]
        if mat is not None and b_in.include_fabric:
            fabric_price = all_prices.get(mat.id)
            f_unit_price = fabric_price.effective_base_unit_price if fabric_price else Decimal("0")
            f_stale = fabric_price.stale_price_warning if fabric_price else True
            if f_stale:
                has_stale_prices = True
        else:
            fabric_price = None
            f_unit_price = Decimal("0")
            f_stale = False

        warnings = list(lay.warnings)
        if fabric_price and fabric_price.warning_message:
            warnings.append(fabric_price.warning_message)
        if fabric_price and fabric_price.sibling_size_suggestion:
            warnings.append(fabric_price.sibling_size_suggestion.suggestion_message)

        effective_tpl_id = b_in.bom_template_id or (prod.default_bom_template_id if prod else None)
        cat_id = (mat.fabric_category_id if mat else None) or (prod.fabric_category_id if prod else None)
        tpl_id, bom_lines, bom_diverged = resolve_bom_for_blind(
            db, lay, cat_id, effective_tpl_id, b_in.bom_items_override, all_prices
        )
        if not b_in.include_fabric and len(bom_lines) == 0:
            raise AppError(
                code="REPAIR_REQUIRES_FABRIC_OR_INSUMO",
                message="Una reparación debe incluir tela o al menos 1 insumo.",
                status_code=422,
            )
        if any(line.stale_price_warning for line in bom_lines):
            has_stale_prices = True

        fabric_cost = (eff_meters * f_unit_price).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        hardware_cost = sum((line.line_cost for line in bom_lines), Decimal("0.00")).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        calculated_unit_net = ((fabric_cost + hardware_cost) * markup).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        unit_net = calculated_unit_net
        if b_in.is_courtesy:
            unit_net = Decimal("0.00")
            override_logs.append(
                {
                    "target_type": OverrideTargetType.BLIND.value,
                    "field_name": "is_courtesy",
                    "calculated_value": str(calculated_unit_net),
                    "overridden_value": "0.00",
                    "reason": (b_in.courtesy_reason or "Cortesía / Garantía ($0 al cliente)").strip(),
                }
            )
        elif b_in.manual_unit_net_price is not None and Decimal(b_in.manual_unit_net_price) != calculated_unit_net:
            unit_net = Decimal(b_in.manual_unit_net_price).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            override_logs.append(
                {
                    "target_type": OverrideTargetType.BLIND.value,
                    "field_name": "unit_net_price",
                    "calculated_value": str(calculated_unit_net),
                    "overridden_value": str(unit_net),
                    "reason": (b_in.price_override_reason or "Precio unitario modificado manualmente").strip(),
                }
            )

        for ev in lay.override_events:
            override_logs.append({"target_type": OverrideTargetType.BLIND.value, **ev})
        if bom_diverged:
            override_logs.append(
                {
                    "target_type": OverrideTargetType.BOM_ITEM.value,
                    "field_name": "bom_items",
                    "calculated_value": str(tpl_id or "default"),
                    "overridden_value": "custom_bom",
                    "reason": "Lista de insumos modificada manualmente en cotización",
                }
            )

        line_total_net = (unit_net * Decimal(b_in.quantity)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        area_m2 = (Decimal(b_in.width_cm) / Decimal("100")) * (Decimal(b_in.height_cm) / Decimal("100"))
        ref_unit_for_m2 = calculated_unit_net if b_in.is_courtesy else unit_net
        price_per_m2 = (
            (ref_unit_for_m2 / area_m2).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            if area_m2 > 0
            else Decimal("0.00")
        )

        is_service_blind = (
            (prod is not None and prod.catalog_kind == CatalogKind.SERVICE)
            or (mat is not None and mat.material_type == MaterialType.REPAIR)
            or (not b_in.include_fabric and prod is None)
        )
        if not is_service_blind:
            total_blinds_count += b_in.quantity
        blinds_subtotal += line_total_net

        base_label = prod.name if prod else (mat.name if mat else "SERVICIO DE REPARACIÓN")
        client_label = format_client_product_name(
            base_label,
            (b_in.model or (mat.model if mat else None)) if b_in.include_fabric else None,
            (b_in.color_variant or (mat.color_variant if mat else None)) if b_in.include_fabric else None,
        )

        calculated_blinds.append(
            {
                "sort_order": idx,
                "room_label": b_in.room_label,
                "product_id": str(prod.id) if prod else None,
                "product_code_snapshot": prod.product_code if prod else (mat.internal_code if mat else "SERVICIO"),
                "material_id": str(mat.id) if mat else None,
                "manual_material_override": bool(b_in.manual_material_override),
                "include_fabric": bool(b_in.include_fabric),
                "is_courtesy": bool(b_in.is_courtesy),
                "internal_code_snapshot": mat.internal_code if mat else (prod.product_code if prod else "SERVICIO"),
                "fabric_name_snapshot": client_label,
                "width_cm": str(lay.width_cm),
                "height_cm": str(lay.height_cm),
                "clearance_top_cm": str(lay.clearance_top_cm),
                "clearance_bottom_cm": str(lay.clearance_bottom_cm),
                "clearance_left_cm": str(lay.clearance_left_cm),
                "clearance_right_cm": str(lay.clearance_right_cm),
                "clearance_overrides": lay.clearance_overrides,
                "tube_allowance_cm": str(lay.tube_allowance_cm),
                "effective_width_cm": str(lay.effective_width_cm),
                "effective_drop_cm": str(lay.effective_drop_cm),
                "selected_roll_width_cm": str(lay.selected_roll_width_cm),
                "is_rotated": lay.is_rotated,
                "calculated_lienzos": lay.calculated_lienzos,
                "applied_lienzos": lay.applied_lienzos,
                "lienzo_override_reason": lay.lienzo_override_reason,
                "fabric_linear_meters": str(eff_meters),
                "fabric_unit_price_snapshot": str(f_unit_price),
                "stale_price_warning": f_stale,
                "bom_template_id": str(tpl_id) if tpl_id else None,
                "bom_diverged": bom_diverged,
                "fabric_cost": str(fabric_cost),
                "hardware_cost": str(hardware_cost),
                "calculated_unit_net_price": str(calculated_unit_net),
                "unit_net_price": str(unit_net),
                "quantity": b_in.quantity,
                "line_total_net": str(line_total_net),
                "price_per_m2": str(price_per_m2),
                "warnings": warnings,
                "bom_items": [_bom_line_to_dict(line) for line in bom_lines],
            }
        )

    services_out = []
    services_subtotal = Decimal("0.00")
    for idx, srv in enumerate(payload.service_items):
        calc_srv_total = _q2(Decimal(srv.quantity) * Decimal(srv.unit_price))
        code_up = srv.code_snapshot.strip().upper()
        if srv.is_courtesy:
            line_total = Decimal("0.00")
            override_logs.append(
                {
                    "target_type": OverrideTargetType.QUOTE.value,
                    "field_name": "service_courtesy",
                    "calculated_value": str(calc_srv_total),
                    "overridden_value": "0.00",
                    "reason": f"Servicio {code_up} marcado como cortesía ($0 al cliente)",
                }
            )
        else:
            line_total = calc_srv_total
        services_subtotal += line_total
        services_out.append(
            {
                "sort_order": idx,
                "material_id": str(srv.material_id) if srv.material_id else None,
                "code_snapshot": code_up,
                "description": srv.description.strip(),
                "quantity": str(srv.quantity),
                "unit_price": str(_q2(Decimal(srv.unit_price))),
                "line_total": str(line_total),
                "is_courtesy": bool(srv.is_courtesy),
            }
        )

    subtotal = _q2(blinds_subtotal + services_subtotal)
    if payload.discount_type == DiscountType.PERCENT:
        discount_amount = _q2(subtotal * (Decimal(payload.discount_value) / Decimal("100")))
    elif payload.discount_type == DiscountType.FIXED:
        discount_amount = _q2(min(subtotal, Decimal(payload.discount_value)))
    else:
        discount_amount = Decimal("0.00")

    taxable_base = _q2(max(Decimal("0.00"), subtotal - discount_amount))
    tax_amount = _q2(taxable_base * tax_rate) if tax_enabled else Decimal("0.00")
    calculated_total = _q2(taxable_base + tax_amount)
    final_total = calculated_total
    if payload.manual_total_amount is not None and Decimal(payload.manual_total_amount) != calculated_total:
        final_total = _q2(Decimal(payload.manual_total_amount))
        override_logs.append(
            {
                "target_type": OverrideTargetType.QUOTE.value,
                "field_name": "total_amount",
                "calculated_value": str(calculated_total),
                "overridden_value": str(final_total),
                "reason": (payload.total_override_reason or "Total final modificado manualmente").strip(),
            }
        )

    installments = []
    for p in plans:
        financed = _q2(final_total * (Decimal("1") + Decimal(p.commission_rate)))
        monthly = _q2(financed / Decimal(p.months))
        installments.append(
            {
                "months": p.months,
                "label": p.label,
                "commission_rate": str(p.commission_rate),
                "installment_amount": str(monthly),
                "financed_total": str(financed),
            }
        )

    return {
        "currency_code": currency_code,
        "currency_suffix": currency_suffix,
        "tax_enabled": tax_enabled,
        "tax_label": tax_label,
        "tax_rate": str(tax_rate),
        "markup_multiplier": str(markup),
        "subtotal_amount": str(subtotal),
        "discount_amount": str(discount_amount),
        "taxable_base": str(taxable_base),
        "tax_amount": str(tax_amount),
        "calculated_total_amount": str(calculated_total),
        "total_amount": str(final_total),
        "total_blinds_count": total_blinds_count,
        "has_manual_overrides": len(override_logs) > 0,
        "has_stale_prices": has_stale_prices,
        "override_badge": "Cotización con modificaciones manuales" if override_logs else None,
        "blinds": calculated_blinds,
        "service_items": services_out,
        "installments": installments,
        "multi_blind_optimization": multi_blind_report,
        "override_logs": override_logs,
        "business_profile_snapshot": {
            "brand_name": settings.brand_name,
            "slogan": settings.slogan,
            "values_line": settings.values_line,
            "commercial_terms": settings.commercial_terms,
            "payment_methods": settings.payment_methods,
            "contact_info": settings.contact_info,
            "default_observations": settings.default_observations,
            "promo_banner_config": settings.promo_banner_config,
        },
    }


def _bom_line_to_dict(line: ResolvedBomLine) -> dict[str, Any]:
    return {
        "material_id": str(line.material_id) if line.material_id else None,
        "is_custom_item": line.is_custom_item,
        "internal_code_snapshot": line.internal_code_snapshot,
        "material_name_snapshot": line.material_name_snapshot,
        "quantity": str(line.quantity),
        "unit_of_measure": line.unit_of_measure,
        "unit_price_snapshot": str(line.unit_price_snapshot),
        "manual_unit_price": str(line.manual_unit_price) if line.manual_unit_price is not None else None,
        "stale_price_warning": line.stale_price_warning,
        "line_cost": str(line.line_cost),
        "is_manual_edit": line.is_manual_edit,
        "override_reason": line.override_reason,
    }
