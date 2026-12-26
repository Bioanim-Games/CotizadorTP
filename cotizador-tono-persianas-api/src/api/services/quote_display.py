"""Client-facing product/repair display formatting and BOM serialization helpers."""

from typing import Any

from api.models.catalog import FinalProduct, Material
from api.schemas.quoter import QuoteBlindIn
from api.services.bom_service import ResolvedBomLine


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


def resolve_blind_display_fields(
    b_in: QuoteBlindIn,
    prod: FinalProduct | None,
    mat: Material | None,
    is_service_blind: bool,
) -> tuple[str, str, str]:
    """Return (product_code_snapshot, internal_code_snapshot, fabric_name_snapshot)."""
    if prod is not None:
        prod_code = prod.product_code
    elif is_service_blind:
        prod_code = "REP"
    elif mat is not None:
        prod_code = mat.internal_code
    else:
        prod_code = "---"

    internal_code = mat.internal_code if mat is not None else prod_code
    custom_desc = " ".join((b_in.custom_description or "").strip().split())

    if custom_desc:
        if b_in.include_fabric:
            client_label = format_client_product_name(
                custom_desc,
                b_in.model or (mat.model if mat else None),
                b_in.color_variant or (mat.color_variant if mat else None),
            )
        else:
            client_label = custom_desc
    else:
        base_label = (
            prod.name
            if prod is not None
            else ("SERVICIO DE REPARACIÓN" if is_service_blind else (mat.name if mat else "PERSIANA"))
        )
        client_label = format_client_product_name(
            base_label,
            (b_in.model or (mat.model if mat else None)) if b_in.include_fabric else None,
            (b_in.color_variant or (mat.color_variant if mat else None)) if b_in.include_fabric else None,
        )

    return prod_code, internal_code, client_label


def bom_line_to_dict(line: ResolvedBomLine) -> dict[str, Any]:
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
