"""Steps 2 & 3 of Safe Mass Uploader: add-new-only default and double-confirmed permanent updates."""

from decimal import Decimal
from typing import Any
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from api.core.errors import AppError
from api.models.catalog import FabricCategory, Material, MaterialRollWidth, PurchaseRecord
from api.models.core import UserProfile, utcnow
from api.models.enums import MaterialType
from api.models.imports import ImportAuditLog, ImportPreviewSession
from api.schemas.imports import ImportApplyOut, ImportApplyRequest
from api.services.import_parser import parse_date_utc
from api.services.import_preview_service import COMPARABLE_MATERIAL_FIELDS, mat_identity
from api.services.pricing_service import compute_purchase_fingerprint


def apply_spreadsheet_import(
    db: Session, payload: ImportApplyRequest, user: UserProfile
) -> ImportApplyOut:
    """Apply staged import: add new records + append-only purchases; updates require double confirmation."""
    session = db.get(ImportPreviewSession, payload.preview_session_id)
    if session is None:
        raise AppError("PREVIEW_NOT_FOUND", "La sesión de vista previa no existe o expiró.", status_code=404)
    if session.applied_at is not None:
        raise AppError("PREVIEW_ALREADY_APPLIED", "Esta importación ya fue aplicada anteriormente.", status_code=409)

    if payload.apply_updates and session.changed_rows and not payload.confirm_permanent_override:
        raise AppError(
            code="PERMANENT_OVERRIDE_CONFIRMATION_REQUIRED",
            message=(
                "ADVERTENCIA PERMANENTE: Debes confirmar explícitamente que deseas sobrescribir "
                "los valores anteriores en la base de datos antes de actualizar registros existentes."
            ),
            status_code=409,
        )

    cats_by_code = {c.code.upper(): c for c in db.scalars(select(FabricCategory)).all()}
    created_by_ident: dict[tuple[str, str, str], Material] = {}
    inserted_count = 0

    for item in session.new_rows:
        d = item["data"]
        cat_id = None
        if d.get("category_code"):
            cat = cats_by_code.get(d["category_code"])
            if cat is None and d["material_type"] == MaterialType.FABRIC.value:
                cat = FabricCategory(code=d["category_code"][:32], name=d["category_code"].title(), is_active=True)
                db.add(cat)
                db.flush()
                cats_by_code[cat.code.upper()] = cat
            cat_id = cat.id if cat else None

        mat = Material(
            internal_code=d["internal_code"],
            name=d["name"],
            material_type=MaterialType(d["material_type"]),
            fabric_category_id=cat_id,
            product_type=d.get("product_type"),
            model=d.get("model"),
            color_variant=d.get("color_variant"),
            supplier_name=d.get("supplier_name"),
            pack_unit_of_measure=d["pack_unit_of_measure"],
            pack_yield=Decimal(d["pack_yield"]),
            base_unit_of_measure=d["base_unit_of_measure"],
            is_rotatable=bool(d["is_rotatable"]),
            max_width_cm=Decimal(d["max_width_cm"]) if d.get("max_width_cm") else None,
            max_height_cm=Decimal(d["max_height_cm"]) if d.get("max_height_cm") else None,
            max_area_m2=Decimal(d["max_area_m2"]) if d.get("max_area_m2") else None,
            min_stock_alert=Decimal(d["min_stock_alert"]),
            notes=d.get("notes"),
        )
        db.add(mat)
        db.flush()
        if d.get("roll_width_cm"):
            db.add(MaterialRollWidth(material_id=mat.id, roll_width_cm=Decimal(d["roll_width_cm"]), display_order=1))
        created_by_ident[mat_identity(mat.internal_code, mat.model, mat.color_variant)] = mat
        inserted_count += 1

    appended_purchases = 0
    for prow in session.append_purchase_rows:
        mat = db.get(Material, uuid.UUID(prow["material_id"])) if prow.get("material_id") else None
        if mat is None:
            mat = created_by_ident.get(tuple(prow["identity"]))  # type: ignore[arg-type]
        if mat is None:
            continue
        purchased_at = parse_date_utc(prow["purchased_at"])
        if purchased_at is None:
            continue
        unit_price = Decimal(prow["unit_price_sin_iva"])
        qty = Decimal(prow["quantity"])
        fp = compute_purchase_fingerprint(
            mat.id,
            purchased_at,
            unit_price,
            qty,
            prow["supplier_name"],
            f"{prow.get('invoice_ref') or ''}|{prow.get('notes') or ''}",
        )
        if db.scalar(select(PurchaseRecord.id).where(PurchaseRecord.row_fingerprint == fp)) is not None:
            continue
        pack_yield = Decimal(mat.pack_yield) if mat.pack_yield else Decimal("1")
        db.add(
            PurchaseRecord(
                material_id=mat.id,
                internal_code_snapshot=mat.internal_code,
                supplier_name=prow["supplier_name"],
                quantity=qty,
                unit_price_sin_iva=unit_price,
                unit_price_con_iva=Decimal(prow["unit_price_con_iva"]) if prow.get("unit_price_con_iva") else None,
                base_unit_price=(unit_price / pack_yield).quantize(Decimal("0.0001")),
                currency_code=prow["currency_code"],
                purchased_at=purchased_at,
                invoice_ref=prow.get("invoice_ref"),
                notes=prow.get("notes"),
                row_fingerprint=fp,
                recorded_by=user.id,
            )
        )
        appended_purchases += 1

    updated_count = 0
    applied_diffs: list[dict[str, Any]] = []
    if payload.apply_updates and payload.confirm_permanent_override:
        selected = set(payload.selected_change_ids)
        for chg in session.changed_rows:
            if selected and chg["change_id"] not in selected:
                continue
            mat = db.get(Material, uuid.UUID(chg["material_id"]))
            if mat is None:
                continue
            inc = chg["incoming"]
            for field in COMPARABLE_MATERIAL_FIELDS:
                val = inc.get(field)
                if field in {"pack_yield", "max_width_cm", "max_height_cm", "max_area_m2", "min_stock_alert"}:
                    setattr(mat, field, Decimal(val) if val is not None else None)
                else:
                    setattr(mat, field, val)
            updated_count += 1
            applied_diffs.append({"change_id": chg["change_id"], "internal_code": mat.internal_code, "diffs": chg["diffs"]})

    session.applied_at = utcnow()
    audit = ImportAuditLog(
        preview_session_id=session.id,
        filename=session.filename,
        file_sha256=session.file_sha256,
        inserted_count=inserted_count,
        appended_purchases_count=appended_purchases,
        updated_count=updated_count,
        skipped_count=int(session.summary.get("unchanged_count", 0)),
        permanent_override_confirmed=bool(payload.apply_updates and payload.confirm_permanent_override),
        diff_snapshot=applied_diffs,
        performed_by=user.id,
    )
    db.add(audit)
    db.commit()
    db.refresh(audit)

    return ImportApplyOut(
        audit_log_id=audit.id,
        inserted_count=inserted_count,
        appended_purchases_count=appended_purchases,
        updated_count=updated_count,
        skipped_count=audit.skipped_count,
        permanent_override_confirmed=audit.permanent_override_confirmed,
        message=(
            f"Importación completada: {inserted_count} nuevo(s), {appended_purchases} compra(s) agregada(s), "
            f"{updated_count} actualizado(s)."
        ),
        created_at=audit.created_at,
    )
