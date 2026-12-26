"""Inventory movements, material & tool purchase registration, and tool status/custody logic."""

from decimal import Decimal, ROUND_HALF_UP
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from api.core.errors import AppError
from api.models.catalog import (
    FinalProduct,
    InventoryMovement,
    Material,
    MaterialRollWidth,
    PurchaseRecord,
    Tool,
    ToolCustodyLog,
)
from api.models.core import UserProfile
from api.models.enums import (
    MaterialType,
    PurchaseItemKind,
    StockMovementType,
    ToolCustodyAction,
    ToolStatus,
)
from api.schemas.catalog import (
    InventoryMovementCreate,
    PurchaseCreate,
    ToolCustodyCreate,
    ToolStatusUpdate,
)
from api.services.pricing_service import compute_purchase_fingerprint, normalize_utc
from api.services.seed_service import ensure_default_settings
from api.services.supplier_service import ensure_supplier_exists


def _resolve_price_con_iva(db: Session, sin_iva: Decimal, con_iva: Decimal | None) -> Decimal:
    if con_iva is not None:
        return Decimal(con_iva).quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)
    settings = ensure_default_settings(db)
    rate = Decimal(settings.default_tax_rate) if settings.default_tax_enabled else Decimal("0")
    return (Decimal(sin_iva) * (Decimal("1") + rate)).quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)


def register_purchase(db: Session, payload: PurchaseCreate, user: UserProfile) -> PurchaseRecord:
    """Append a new Material or Tool purchase record (unique UUID id), updating stock or tools table."""
    supplier_clean = payload.supplier_name.strip()
    ensure_supplier_exists(db, supplier_clean)
    purchased_at = normalize_utc(payload.purchased_at)
    price_con_iva = _resolve_price_con_iva(db, payload.unit_price_sin_iva, payload.unit_price_con_iva)

    if payload.item_kind == PurchaseItemKind.TOOL:
        tool: Tool | None = None
        if payload.tool_id is not None:
            tool = db.get(Tool, payload.tool_id)
            if tool is None:
                raise AppError("TOOL_NOT_FOUND", "La herramienta seleccionada no existe.", status_code=404)
        elif payload.new_tool is not None:
            t_code = payload.new_tool.code.strip().upper()
            existing_tool = db.scalar(select(Tool).where(Tool.code == t_code))
            if existing_tool is not None:
                tool = existing_tool
            else:
                tool = Tool(
                    code=t_code,
                    name=payload.new_tool.name.strip(),
                    serial_number=payload.new_tool.serial_number,
                    condition_notes=payload.new_tool.condition_notes,
                    status=ToolStatus.FUNCTIONAL,
                )
                db.add(tool)
                db.flush()
        else:
            raise AppError(
                "TOOL_REQUIRED",
                "Selecciona una herramienta existente o captura el código y nombre de la nueva herramienta.",
                status_code=422,
            )

        record = PurchaseRecord(
            item_kind=PurchaseItemKind.TOOL,
            material_id=None,
            tool_id=tool.id,
            internal_code_snapshot=tool.code,
            item_description_snapshot=tool.name,
            supplier_name=supplier_clean,
            quantity=payload.quantity,
            unit_price_sin_iva=payload.unit_price_sin_iva,
            unit_price_con_iva=price_con_iva,
            base_unit_price=Decimal(payload.unit_price_sin_iva).quantize(Decimal("0.0001")),
            currency_code=payload.currency_code.upper(),
            purchased_at=purchased_at,
            invoice_ref=payload.invoice_ref,
            notes=payload.notes,
            row_fingerprint=compute_purchase_fingerprint(
                tool.id,
                purchased_at,
                payload.unit_price_sin_iva,
                payload.quantity,
                supplier_clean,
                f"TOOL|{payload.invoice_ref or ''}",
            ),
            recorded_by=user.id,
        )
        db.add(record)
        db.commit()
        db.refresh(record)
        return record

    # MATERIAL purchase (existing or inline created)
    material: Material | None = None
    if payload.material_id is not None:
        material = db.get(Material, payload.material_id)
        if material is None:
            raise AppError(
                code="MATERIAL_NOT_FOUND",
                message="El material seleccionado no existe en el catálogo.",
                status_code=404,
            )
    elif payload.new_material is not None:
        nm = payload.new_material
        if nm.material_type == MaterialType.FABRIC and not (nm.color_variant or "").strip():
            raise AppError(
                code="COLOR_REQUIRED",
                message="Para registrar una tela nueva debes especificar su color.",
                status_code=422,
            )
        linked_prod = db.get(FinalProduct, nm.product_id) if nm.product_id else None
        m_code = nm.internal_code.strip().upper()
        material = Material(
            internal_code=m_code,
            name=nm.name.strip(),
            material_type=nm.material_type,
            product_id=linked_prod.id if linked_prod else None,
            fabric_category_id=linked_prod.fabric_category_id if linked_prod else None,
            product_type=linked_prod.product_type if linked_prod else None,
            model=(nm.model or "").strip().upper() or None,
            color_variant=(nm.color_variant or "").strip().upper() or None,
            supplier_name=supplier_clean,
            pack_unit_of_measure=nm.pack_unit_of_measure.strip() or "pza",
            pack_yield=nm.pack_yield,
            base_unit_of_measure=nm.base_unit_of_measure.strip() or "pza",
            roll_width_cm=nm.roll_width_cm,
            is_rotatable=nm.is_rotatable,
            current_stock=Decimal("0"),
        )
        db.add(material)
        db.flush()
        if nm.roll_width_cm is not None:
            db.add(MaterialRollWidth(material_id=material.id, roll_width_cm=nm.roll_width_cm, display_order=1))
    else:
        raise AppError(
            code="MATERIAL_REQUIRED",
            message="Selecciona un material existente o captura el código y nombre del nuevo artículo.",
            status_code=422,
        )

    if not material.supplier_name:
        material.supplier_name = supplier_clean

    pack_yield = Decimal(material.pack_yield) if material.pack_yield else Decimal("1")
    base_unit_price = (Decimal(payload.unit_price_sin_iva) / pack_yield).quantize(Decimal("0.0001"))

    record = PurchaseRecord(
        item_kind=PurchaseItemKind.MATERIAL,
        material_id=material.id,
        tool_id=None,
        internal_code_snapshot=material.internal_code,
        item_description_snapshot=material.name,
        supplier_name=supplier_clean,
        quantity=payload.quantity,
        unit_price_sin_iva=payload.unit_price_sin_iva,
        unit_price_con_iva=price_con_iva,
        base_unit_price=base_unit_price,
        currency_code=payload.currency_code.upper(),
        purchased_at=purchased_at,
        invoice_ref=payload.invoice_ref,
        notes=payload.notes,
        row_fingerprint=compute_purchase_fingerprint(
            material.id,
            purchased_at,
            payload.unit_price_sin_iva,
            payload.quantity,
            supplier_clean,
            payload.invoice_ref,
        ),
        recorded_by=user.id,
    )
    db.add(record)
    db.flush()

    new_stock = Decimal(material.current_stock) + Decimal(payload.quantity)
    material.current_stock = new_stock
    db.add(
        InventoryMovement(
            material_id=material.id,
            movement_type=StockMovementType.PURCHASE,
            quantity_delta=payload.quantity,
            stock_after=new_stock,
            reference_type="PURCHASE",
            reference_id=record.id,
            reason=f"Compra a {record.supplier_name}",
            performed_by=user.id,
        )
    )
    db.commit()
    db.refresh(record)
    return record


def register_inventory_movement(
    db: Session, payload: InventoryMovementCreate, user: UserProfile
) -> InventoryMovement:
    material = db.get(Material, payload.material_id)
    if material is None:
        raise AppError(
            code="MATERIAL_NOT_FOUND",
            message="El material no existe en el catálogo.",
            status_code=404,
        )
    delta = Decimal(payload.quantity_delta)
    if payload.movement_type == StockMovementType.OUT and delta > 0:
        delta = -delta
    elif payload.movement_type == StockMovementType.IN and delta < 0:
        delta = abs(delta)

    new_stock = Decimal(material.current_stock) + delta
    if new_stock < 0:
        raise AppError(
            code="INSUFFICIENT_STOCK",
            message="No hay existencias suficientes para realizar la salida solicitada.",
            status_code=409,
        )
    material.current_stock = new_stock
    movement = InventoryMovement(
        material_id=material.id,
        movement_type=payload.movement_type,
        quantity_delta=delta,
        stock_after=new_stock,
        reference_type="MANUAL",
        reason=payload.reason.strip(),
        performed_by=user.id,
    )
    db.add(movement)
    db.commit()
    db.refresh(movement)
    return movement


def record_tool_custody(
    db: Session, tool_id: uuid.UUID, payload: ToolCustodyCreate, user: UserProfile
) -> tuple[Tool, ToolCustodyLog]:
    tool = db.get(Tool, tool_id)
    if tool is None:
        raise AppError(
            code="TOOL_NOT_FOUND",
            message="La herramienta no existe en el catálogo.",
            status_code=404,
        )

    if payload.action == ToolCustodyAction.CHECK_OUT:
        custodian = payload.custodian_id or user.id
        tool.status = ToolStatus.IN_USE
        tool.current_custodian_id = custodian
    elif payload.action == ToolCustodyAction.CHECK_IN:
        tool.status = ToolStatus.FUNCTIONAL
        tool.current_custodian_id = None
    elif payload.action == ToolCustodyAction.MAINTENANCE:
        tool.status = ToolStatus.AT_REPAIR
        tool.current_custodian_id = None
    elif payload.action == ToolCustodyAction.LOST:
        tool.status = ToolStatus.LOST

    if payload.condition_notes is not None:
        tool.condition_notes = payload.condition_notes

    log = ToolCustodyLog(
        tool_id=tool.id,
        custodian_id=payload.custodian_id or (user.id if payload.action == ToolCustodyAction.CHECK_OUT else None),
        action=payload.action,
        condition_notes=payload.condition_notes,
        performed_by=user.id,
    )
    db.add(log)
    db.commit()
    db.refresh(tool)
    db.refresh(log)
    return tool, log


def update_tool_status(
    db: Session, tool_id: uuid.UUID, payload: ToolStatusUpdate, user: UserProfile
) -> Tool:
    tool = db.get(Tool, tool_id)
    if tool is None:
        raise AppError("TOOL_NOT_FOUND", "La herramienta no existe en el catálogo.", status_code=404)

    tool.status = payload.status
    if payload.status == ToolStatus.IN_USE:
        tool.current_custodian_id = payload.custodian_id or tool.current_custodian_id or user.id
    elif payload.status in {ToolStatus.FUNCTIONAL, ToolStatus.AVAILABLE, ToolStatus.SOLD, ToolStatus.TRASHED}:
        tool.current_custodian_id = None
    elif payload.custodian_id is not None:
        tool.current_custodian_id = payload.custodian_id

    if payload.condition_notes is not None:
        tool.condition_notes = payload.condition_notes.strip() or None

    db.add(
        ToolCustodyLog(
            tool_id=tool.id,
            custodian_id=tool.current_custodian_id,
            action=ToolCustodyAction.STATUS_CHANGE,
            condition_notes=f"Estado: {payload.status.value}" + (f" · {tool.condition_notes}" if tool.condition_notes else ""),
            performed_by=user.id,
        )
    )
    db.commit()
    db.refresh(tool)
    return tool
