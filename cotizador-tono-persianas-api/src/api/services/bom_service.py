"""Dynamic BOM resolution, manual price / custom item overrides, and template CRUD."""

from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP
import uuid

from sqlalchemy import select, update
from sqlalchemy.orm import Session, selectinload

from api.core.errors import AppError
from api.models.catalog import FinalProduct, Material
from api.models.core import UserProfile
from api.models.enums import BomCalcRule
from api.models.quoter import BomTemplate, BomTemplateItem, QuoteBlind
from api.schemas.catalog import EffectivePriceOut
from api.schemas.quoter import BomTemplateCreate, BomTemplateUpdate, QuoteBomOverrideIn
from api.services.fabric_layout_service import BlindLayoutResult


@dataclass
class ResolvedBomLine:
    material_id: uuid.UUID | None
    is_custom_item: bool
    internal_code_snapshot: str
    material_name_snapshot: str
    quantity: Decimal
    unit_of_measure: str
    unit_price_snapshot: Decimal
    manual_unit_price: Decimal | None
    stale_price_warning: bool
    line_cost: Decimal
    is_manual_edit: bool
    override_reason: str | None


def _compute_rule_qty(rule: BomCalcRule, factor: Decimal, layout: BlindLayoutResult) -> Decimal:
    if rule == BomCalcRule.PER_BLIND or rule == BomCalcRule.FIXED:
        qty = factor
    elif rule == BomCalcRule.PER_LINEAR_METER_WIDTH:
        if layout.width_cm <= 0:
            raise AppError(
                code="REPAIR_DIMENSIONS_REQUIRED",
                message="La plantilla de insumos seleccionada requiere capturar Ancho (cm) mayor a 0.",
                status_code=422,
            )
        qty = (layout.effective_width_cm / Decimal("100")) * factor
    elif rule == BomCalcRule.PER_LINEAR_METER_HEIGHT:
        if layout.height_cm <= 0:
            raise AppError(
                code="REPAIR_DIMENSIONS_REQUIRED",
                message="La plantilla de insumos seleccionada requiere capturar Alto (cm) mayor a 0.",
                status_code=422,
            )
        qty = (layout.effective_drop_cm / Decimal("100")) * factor
    elif rule == BomCalcRule.PER_LIENZO:
        qty = Decimal(layout.applied_lienzos) * factor
    else:
        qty = factor
    return qty.quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)


def resolve_bom_for_blind(
    db: Session,
    layout: BlindLayoutResult,
    fabric_category_id: uuid.UUID | None,
    bom_template_id: uuid.UUID | None,
    bom_override: list[QuoteBomOverrideIn] | None,
    prices_map: dict[uuid.UUID, EffectivePriceOut],
) -> tuple[uuid.UUID | None, list[ResolvedBomLine], bool]:
    """Resolve hardware BOM lines; supports manual unit price overrides and custom free-text insumos."""
    template: BomTemplate | None = None
    if bom_template_id is not None:
        template = db.scalar(
            select(BomTemplate)
            .options(selectinload(BomTemplate.items))
            .where(BomTemplate.id == bom_template_id)
        )
    elif fabric_category_id is not None:
        template = db.scalar(
            select(BomTemplate)
            .options(selectinload(BomTemplate.items))
            .where(
                BomTemplate.fabric_category_id == fabric_category_id,
                BomTemplate.is_master.is_(True),
                BomTemplate.is_active.is_(True),
            )
        )

    template_material_ids = [item.material_id for item in template.items] if template else []
    if bom_override is not None:
        override_ids = [o.material_id for o in bom_override if o.material_id is not None]
        mats = (
            {m.id: m for m in db.scalars(select(Material).where(Material.id.in_(override_ids))).all()}
            if override_ids
            else {}
        )
        lines: list[ResolvedBomLine] = []
        for ov in bom_override:
            if ov.material_id is None:
                unit_p = Decimal(ov.manual_unit_price or Decimal("0"))
                cost = (Decimal(ov.quantity) * unit_p).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
                lines.append(
                    ResolvedBomLine(
                        material_id=None,
                        is_custom_item=True,
                        internal_code_snapshot="MANUAL",
                        material_name_snapshot=(ov.custom_name or "Insumo personalizado").strip(),
                        quantity=Decimal(ov.quantity),
                        unit_of_measure=(ov.custom_unit or "pza").strip() or "pza",
                        unit_price_snapshot=unit_p,
                        manual_unit_price=unit_p,
                        stale_price_warning=False,
                        line_cost=cost,
                        is_manual_edit=True,
                        override_reason=ov.override_reason or "Insumo agregado manualmente",
                    )
                )
                continue

            mat = mats.get(ov.material_id)
            if mat is None:
                continue
            if ov.manual_unit_price is not None:
                unit_p = Decimal(ov.manual_unit_price)
                manual_p: Decimal | None = unit_p
                stale = False
                reason = ov.override_reason or "Precio modificado manualmente"
            else:
                price_info = prices_map.get(mat.id)
                unit_p = price_info.effective_base_unit_price if price_info else Decimal("0")
                manual_p = None
                stale = price_info.stale_price_warning if price_info else True
                reason = ov.override_reason

            cost = (Decimal(ov.quantity) * unit_p).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            lines.append(
                ResolvedBomLine(
                    material_id=mat.id,
                    is_custom_item=False,
                    internal_code_snapshot=mat.internal_code,
                    material_name_snapshot=mat.name,
                    quantity=Decimal(ov.quantity),
                    unit_of_measure=mat.base_unit_of_measure,
                    unit_price_snapshot=unit_p,
                    manual_unit_price=manual_p,
                    stale_price_warning=stale,
                    line_cost=cost,
                    is_manual_edit=ov.is_manual_edit or manual_p is not None,
                    override_reason=reason,
                )
            )
        diverged = (
            set(override_ids) != set(template_material_ids)
            or any(o.is_manual_edit or o.material_id is None or o.manual_unit_price is not None for o in bom_override)
        )
        return (template.id if template else None), lines, diverged

    if template is None or not template.items:
        return (template.id if template else None), [], False

    mats = {m.id: m for m in db.scalars(select(Material).where(Material.id.in_(template_material_ids))).all()}
    lines = []
    for item in template.items:
        mat = mats.get(item.material_id)
        if mat is None:
            continue
        qty = _compute_rule_qty(item.calc_rule, Decimal(item.quantity_factor), layout)
        price_info = prices_map.get(mat.id)
        unit_p = price_info.effective_base_unit_price if price_info else Decimal("0")
        stale = price_info.stale_price_warning if price_info else True
        cost = (qty * unit_p).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        lines.append(
            ResolvedBomLine(
                material_id=mat.id,
                is_custom_item=False,
                internal_code_snapshot=mat.internal_code,
                material_name_snapshot=mat.name,
                quantity=qty,
                unit_of_measure=mat.base_unit_of_measure,
                unit_price_snapshot=unit_p,
                manual_unit_price=None,
                stale_price_warning=stale,
                line_cost=cost,
                is_manual_edit=False,
                override_reason=None,
            )
        )
    return template.id, lines, False


def create_bom_template(db: Session, payload: BomTemplateCreate, user: UserProfile) -> BomTemplate:
    code = payload.code.strip().upper()
    if db.scalar(select(BomTemplate.id).where(BomTemplate.code == code)) is not None:
        raise AppError("TEMPLATE_EXISTS", f"Ya existe una plantilla de insumos con el código {code}.", status_code=409)
    tpl = BomTemplate(
        code=code,
        name=payload.name.strip(),
        catalog_kind=payload.catalog_kind,
        fabric_category_id=payload.fabric_category_id,
        is_master=payload.is_master,
        parent_template_id=payload.parent_template_id,
        created_by=user.id,
    )
    db.add(tpl)
    db.flush()
    for idx, item in enumerate(payload.items):
        db.add(
            BomTemplateItem(
                template_id=tpl.id,
                material_id=item.material_id,
                calc_rule=item.calc_rule,
                quantity_factor=item.quantity_factor,
                is_required=item.is_required,
                sort_order=item.sort_order or idx,
            )
        )
    db.commit()
    db.refresh(tpl)
    return tpl


def update_bom_template(db: Session, template_id: uuid.UUID, payload: BomTemplateUpdate) -> BomTemplate:
    tpl = db.scalar(select(BomTemplate).options(selectinload(BomTemplate.items)).where(BomTemplate.id == template_id))
    if tpl is None:
        raise AppError("TEMPLATE_NOT_FOUND", "La plantilla de insumos no fue encontrada.", status_code=404)
    if payload.name is not None:
        tpl.name = payload.name.strip()
    if payload.catalog_kind is not None:
        tpl.catalog_kind = payload.catalog_kind
    if payload.is_active is not None:
        tpl.is_active = payload.is_active
    if payload.items is not None:
        tpl.items.clear()
        db.flush()
        for idx, item in enumerate(payload.items):
            tpl.items.append(
                BomTemplateItem(
                    material_id=item.material_id,
                    calc_rule=item.calc_rule,
                    quantity_factor=item.quantity_factor,
                    is_required=item.is_required,
                    sort_order=item.sort_order or idx,
                )
            )
    db.commit()
    db.refresh(tpl)
    return tpl


def delete_bom_template(db: Session, template_id: uuid.UUID) -> dict[str, object]:
    tpl = db.get(BomTemplate, template_id)
    if tpl is None:
        raise AppError("TEMPLATE_NOT_FOUND", "La plantilla de insumos no fue encontrada.", status_code=404)

    used_in_quotes = db.scalar(select(QuoteBlind.id).where(QuoteBlind.bom_template_id == template_id).limit(1))
    used_in_products = db.scalar(
        select(FinalProduct.id).where(FinalProduct.default_bom_template_id == template_id).limit(1)
    )
    used_as_parent = db.scalar(
        select(BomTemplate.id).where(BomTemplate.parent_template_id == template_id).limit(1)
    )

    if used_in_quotes or used_in_products or used_as_parent:
        tpl.is_active = False
        db.execute(
            update(FinalProduct)
            .where(FinalProduct.default_bom_template_id == template_id)
            .values(default_bom_template_id=None)
        )
        db.commit()
        return {
            "deleted": False,
            "deactivated": True,
            "message": f"La plantilla {tpl.code} tiene referencias históricas; se desactivó correctamente.",
        }

    db.delete(tpl)
    db.commit()
    return {
        "deleted": True,
        "deactivated": False,
        "message": f"La plantilla {tpl.code} fue eliminada permanentemente.",
    }
