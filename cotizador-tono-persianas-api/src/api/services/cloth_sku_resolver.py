"""Automatic optimal Cloth Material SKU resolver for the 2-Layer Catalog (Product -> Model -> Color -> Width SKU)."""

from decimal import Decimal
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from api.core.errors import AppError
from api.models.catalog import FinalProduct, Material
from api.models.core import BusinessSettings
from api.models.enums import CatalogKind, MaterialType
from api.schemas.catalog import EffectivePriceOut
from api.schemas.quoter import QuoteBlindIn
from api.services.fabric_layout_service import BlindLayoutResult, evaluate_single_blind_layout


def get_material_roll_widths(mat: Material) -> list[Decimal]:
    widths = [Decimal(rw.roll_width_cm) for rw in (mat.roll_widths or []) if rw.is_active]
    if mat.roll_width_cm is not None and Decimal(mat.roll_width_cm) not in widths:
        widths.append(Decimal(mat.roll_width_cm))
    return sorted(w for w in widths if w > 0)


def _pick_best_candidate(
    candidates: list[Material],
    blind_in: QuoteBlindIn,
    settings: BusinessSettings,
    all_prices: dict[uuid.UUID, EffectivePriceOut],
) -> tuple[Material, BlindLayoutResult, list[Decimal]]:
    best_choice: tuple[tuple, Material, BlindLayoutResult, list[Decimal]] | None = None
    for mat in candidates:
        widths = get_material_roll_widths(mat)
        lay = evaluate_single_blind_layout(
            material=mat,
            roll_widths_cm=widths,
            width_cm=Decimal(blind_in.width_cm),
            height_cm=Decimal(blind_in.height_cm),
            top=blind_in.clearance_top_cm,
            bottom=blind_in.clearance_bottom_cm,
            left=blind_in.clearance_left_cm,
            right=blind_in.clearance_right_cm,
            clearance_overrides=blind_in.clearance_overrides,
            manual_lienzos=blind_in.manual_lienzos,
            lienzo_override_reason=blind_in.lienzo_override_reason,
            settings=settings,
        )
        pinfo = all_prices.get(mat.id)
        stale_rank = 1 if (pinfo is None or pinfo.stale_price_warning) else 0
        unit_p = pinfo.effective_base_unit_price if pinfo else Decimal("0")
        est_cost = lay.fabric_linear_meters * unit_p
        score = (lay.applied_lienzos, lay.fabric_linear_meters, lay.selected_roll_width_cm, stale_rank, est_cost)
        if best_choice is None or score < best_choice[0]:
            best_choice = (score, mat, lay, widths)
    assert best_choice is not None
    return best_choice[1], best_choice[2], best_choice[3]


def _query_candidates(
    db: Session, product_id: uuid.UUID | None, model: str | None, color_variant: str | None
) -> list[Material]:
    stmt = (
        select(Material)
        .options(selectinload(Material.roll_widths))
        .where(Material.is_active.is_(True))
    )
    if product_id is not None:
        stmt = stmt.where(Material.product_id == product_id)
    else:
        stmt = stmt.where(Material.material_type.in_([MaterialType.FABRIC, MaterialType.REPAIR]))
    candidates = list(db.scalars(stmt).all())
    if model and model.strip():
        target_model = model.strip().upper()
        candidates = [m for m in candidates if (m.model or "").strip().upper() == target_model]
    if color_variant and color_variant.strip():
        target_color = color_variant.strip().upper()
        candidates = [m for m in candidates if (m.color_variant or "").strip().upper() == target_color]
    return candidates


def resolve_blind_cloth_sku(
    db: Session,
    blind_in: QuoteBlindIn,
    settings: BusinessSettings,
    all_prices: dict[uuid.UUID, EffectivePriceOut],
) -> tuple[Material, FinalProduct | None, BlindLayoutResult, list[Decimal]]:
    """
    Resolve the exact Cloth Material SKU for a blind or repair:
    - Enforces strict color lock (never swaps colors to optimize width/price).
    - Supports free catalog fabric selection on repairs (with or without product_id),
      without reclassifying a free-form REP repair as a FinalProduct.
    """
    if blind_in.material_id is not None:
        mat = db.scalar(
            select(Material).options(selectinload(Material.roll_widths)).where(Material.id == blind_in.material_id)
        )
        if mat is None:
            raise AppError("MATERIAL_NOT_FOUND", "La tela seleccionada no existe en el catálogo.", status_code=404)
        if blind_in.color_variant and blind_in.color_variant.strip():
            req_color = blind_in.color_variant.strip().upper()
            mat_color = (mat.color_variant or "").strip().upper()
            if mat_color != req_color:
                raise AppError(
                    code="COLOR_MISMATCH",
                    message=(
                        f"El rollo seleccionado ({mat.internal_code}, color {mat.color_variant or 'N/D'}) "
                        f"no corresponde al color elegido ({blind_in.color_variant}). "
                        "Solo puedes cambiar el ancho dentro del mismo color."
                    ),
                    status_code=422,
                )
        if blind_in.product_id is not None:
            prod = db.get(FinalProduct, blind_in.product_id)
        elif blind_in.is_service_item:
            prod = None
        else:
            prod = db.get(FinalProduct, mat.product_id) if mat.product_id else None

        widths = get_material_roll_widths(mat)
        lay = evaluate_single_blind_layout(
            material=mat,
            roll_widths_cm=widths,
            width_cm=Decimal(blind_in.width_cm),
            height_cm=Decimal(blind_in.height_cm),
            top=blind_in.clearance_top_cm,
            bottom=blind_in.clearance_bottom_cm,
            left=blind_in.clearance_left_cm,
            right=blind_in.clearance_right_cm,
            clearance_overrides=blind_in.clearance_overrides,
            manual_lienzos=blind_in.manual_lienzos,
            lienzo_override_reason=blind_in.lienzo_override_reason,
            settings=settings,
        )
        if blind_in.manual_material_override:
            sibling_prod_id = mat.product_id if (blind_in.is_service_item or prod is None) else prod.id
            candidates = _query_candidates(
                db,
                sibling_prod_id,
                blind_in.model or mat.model,
                blind_in.color_variant or mat.color_variant,
            )
            if candidates:
                rec_mat, rec_lay, _ = _pick_best_candidate(candidates, blind_in, settings, all_prices)
                if rec_mat.id != mat.id:
                    if lay.selected_roll_width_cm < rec_lay.selected_roll_width_cm:
                        lay.warnings.append(
                            f"Rollo seleccionado manualmente ({lay.selected_roll_width_cm} cm) es más angosto que el recomendado "
                            f"({rec_mat.internal_code}, {rec_lay.selected_roll_width_cm} cm); puede requerir más lienzos o rotación."
                        )
                    elif lay.selected_roll_width_cm > rec_lay.selected_roll_width_cm:
                        lay.warnings.append(
                            f"Rollo seleccionado manualmente ({lay.selected_roll_width_cm} cm) es más ancho que el recomendado "
                            f"({rec_mat.internal_code}, {rec_lay.selected_roll_width_cm} cm); verifica el costo y merma de tela."
                        )
        return mat, prod, lay, widths

    prod: FinalProduct | None = None
    if blind_in.product_id is not None:
        prod = db.get(FinalProduct, blind_in.product_id)
        if prod is None:
            raise AppError("PRODUCT_NOT_FOUND", "El producto final seleccionado no existe.", status_code=404)
    elif not blind_in.is_service_item:
        raise AppError(
            code="PRODUCT_OR_MATERIAL_REQUIRED",
            message="Debes seleccionar un producto final o una tela específica.",
            status_code=422,
        )

    is_repair = bool(blind_in.is_service_item) or (prod is not None and prod.catalog_kind == CatalogKind.SERVICE)
    if prod is not None:
        candidates = _query_candidates(db, prod.id, blind_in.model, blind_in.color_variant)
        if not candidates and is_repair and ((blind_in.model or "").strip() or (blind_in.color_variant or "").strip()):
            candidates = _query_candidates(db, None, blind_in.model, blind_in.color_variant)
    else:
        if not (blind_in.model or "").strip() and not (blind_in.color_variant or "").strip():
            raise AppError(
                code="FABRIC_REQUIRED",
                message="Selecciona el modelo y color de la tela para la reparación.",
                status_code=422,
            )
        candidates = _query_candidates(db, None, blind_in.model, blind_in.color_variant)

    if not candidates:
        raise AppError(
            code="NO_CLOTH_SKU_FOR_SELECTION",
            message="No hay rollos de tela registrados para el producto, modelo y color seleccionados.",
            status_code=404,
        )

    best_mat, best_lay, best_widths = _pick_best_candidate(candidates, blind_in, settings, all_prices)
    return best_mat, prod, best_lay, best_widths
