"""Supplier catalog management, automatic suffix propagation, and code_change_logs audit history."""

import uuid

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from api.core.errors import AppError
from api.models.catalog import CodeChangeLog, Material, PurchaseRecord, Supplier
from api.models.core import UserProfile
from api.services.insumo_code_service import supplier_tag


def record_code_change(
    db: Session,
    *,
    entity_type: str,
    entity_id: uuid.UUID,
    old_code: str,
    new_code: str,
    reason: str | None,
    user: UserProfile | None,
) -> CodeChangeLog | None:
    old_clean = old_code.strip().upper()
    new_clean = new_code.strip().upper()
    if not old_clean or not new_clean or old_clean == new_clean:
        return None
    entry = CodeChangeLog(
        entity_type=entity_type,
        entity_id=entity_id,
        old_code=old_clean,
        new_code=new_clean,
        reason=reason,
        changed_by=user.id if user else None,
    )
    db.add(entry)
    return entry


def ensure_supplier_exists(db: Session, supplier_name: str) -> Supplier:
    clean_name = supplier_name.strip()
    existing = db.scalar(select(Supplier).where(func.lower(Supplier.name) == clean_name.lower()))
    if existing is not None:
        return existing

    used_codes = set(db.scalars(select(Supplier.code)).all())
    base_code = supplier_tag(clean_name)
    candidate = base_code
    suffix = 2
    while candidate in used_codes:
        candidate = f"{base_code[:5]}{suffix}"
        suffix += 1

    sup = Supplier(code=candidate, name=clean_name, is_active=True)
    db.add(sup)
    db.flush()
    return sup


def ensure_suppliers_seeded(db: Session) -> list[Supplier]:
    """Idempotently populate suppliers from existing purchase_records and materials."""
    names: set[str] = set()
    for n in db.scalars(select(PurchaseRecord.supplier_name).distinct()).all():
        if n and n.strip():
            names.add(n.strip())
    for n in db.scalars(select(Material.supplier_name).where(Material.supplier_name.is_not(None)).distinct()).all():
        if n and n.strip():
            names.add(n.strip())

    created_any = False
    existing_lower = {n.lower() for n in db.scalars(select(Supplier.name)).all()}
    for name in sorted(names):
        if name.lower() not in existing_lower:
            ensure_supplier_exists(db, name)
            existing_lower.add(name.lower())
            created_any = True
    if created_any:
        db.commit()

    return list(
        db.scalars(select(Supplier).where(Supplier.is_active.is_(True)).order_by(Supplier.code, Supplier.name)).all()
    )


def update_supplier_and_propagate(
    db: Session,
    supplier_id: uuid.UUID,
    *,
    code: str | None,
    name: str | None,
    phone: str | None,
    email: str | None,
    notes: str | None,
    is_active: bool | None,
    user: UserProfile,
) -> tuple[Supplier, int]:
    """
    Update supplier metadata. If `code` changes (e.g., MAX -> MXD):
    - Logs the supplier code rename in `code_change_logs`.
    - Automatically renames the `-OLD` suffix to `-NEW` on all linked materials of that supplier
      and updates `purchase_records.internal_code_snapshot`.
    - Logs every renamed material code in `code_change_logs`.
    - NEVER mutates frozen `VENDIDA` quote snapshots!
    """
    sup = db.get(Supplier, supplier_id)
    if sup is None:
        raise AppError("SUPPLIER_NOT_FOUND", "El proveedor no fue encontrado.", status_code=404)

    old_code = sup.code.strip().upper()
    old_name = sup.name.strip()

    if code is not None and code.strip():
        new_code = code.strip().upper()
        conflict = db.scalar(select(Supplier.id).where(Supplier.code == new_code, Supplier.id != supplier_id))
        if conflict is not None:
            raise AppError(
                "SUPPLIER_CODE_EXISTS",
                f"Ya existe otro proveedor con el código {new_code}.",
                status_code=409,
            )
        sup.code = new_code
    else:
        new_code = old_code

    if name is not None and name.strip():
        new_name = name.strip()
        name_conflict = db.scalar(
            select(Supplier.id).where(func.lower(Supplier.name) == new_name.lower(), Supplier.id != supplier_id)
        )
        if name_conflict is not None:
            raise AppError(
                "SUPPLIER_NAME_EXISTS",
                f"Ya existe otro proveedor llamado {new_name}.",
                status_code=409,
            )
        sup.name = new_name
    else:
        new_name = old_name

    if phone is not None:
        sup.phone = phone.strip() or None
    if email is not None:
        sup.email = email.strip() or None
    if notes is not None:
        sup.notes = notes.strip() or None
    if is_active is not None:
        sup.is_active = is_active

    # Propagate supplier display name if changed
    if new_name != old_name:
        db.execute(
            update(Material)
            .where(func.lower(Material.supplier_name) == old_name.lower())
            .values(supplier_name=new_name)
        )
        db.execute(
            update(PurchaseRecord)
            .where(func.lower(PurchaseRecord.supplier_name) == old_name.lower())
            .values(supplier_name=new_name)
        )

    renamed_materials = 0
    if new_code != old_code:
        record_code_change(
            db,
            entity_type="SUPPLIER",
            entity_id=sup.id,
            old_code=old_code,
            new_code=new_code,
            reason=f"Cambio de código de proveedor ({sup.name})",
            user=user,
        )
        mats = list(
            db.scalars(
                select(Material).where(func.lower(Material.supplier_name) == new_name.lower())
            ).all()
        )
        existing_codes = {m.internal_code.upper() for m in db.scalars(select(Material)).all()}
        suffix_old = f"-{old_code}"
        for mat in mats:
            cur = mat.internal_code.strip().upper()
            if cur.endswith(suffix_old):
                candidate = f"{cur[:-len(suffix_old)]}-{new_code}"
            else:
                continue
            if candidate == cur:
                continue
            final_code = candidate
            idx = 2
            while final_code in existing_codes:
                final_code = f"{candidate}-{idx}"
                idx += 1
            existing_codes.discard(cur)
            existing_codes.add(final_code)
            mat.internal_code = final_code
            db.execute(
                update(PurchaseRecord)
                .where(PurchaseRecord.material_id == mat.id)
                .values(internal_code_snapshot=final_code)
            )
            record_code_change(
                db,
                entity_type="MATERIAL",
                entity_id=mat.id,
                old_code=cur,
                new_code=final_code,
                reason=f"Actualizado automáticamente por cambio de proveedor {old_code} → {new_code}",
                user=user,
            )
            renamed_materials += 1

    db.commit()
    db.refresh(sup)
    return sup, renamed_materials
