"""Suppliers catalog CRUD and code change audit history endpoints."""

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from api.core.auth import get_current_user, require_admin_or_owner
from api.core.database import get_db
from api.core.errors import AppError
from api.models.catalog import CodeChangeLog, Supplier
from api.models.core import UserProfile
from api.schemas.catalog import CodeChangeLogOut, SupplierCreate, SupplierOut, SupplierUpdate
from api.services.supplier_service import ensure_suppliers_seeded, update_supplier_and_propagate

router = APIRouter(prefix="/api/v1", tags=["suppliers-and-audit"])


@router.get("/suppliers", response_model=list[SupplierOut])
def list_suppliers(
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[Supplier]:
    return ensure_suppliers_seeded(db)


@router.post("/suppliers", response_model=SupplierOut, status_code=201)
def create_supplier(
    payload: SupplierCreate,
    _user: UserProfile = Depends(require_admin_or_owner),
    db: Session = Depends(get_db),
) -> Supplier:
    code = payload.code.strip().upper()
    name = payload.name.strip()
    if db.scalar(select(Supplier.id).where(Supplier.code == code)) is not None:
        raise AppError("SUPPLIER_CODE_EXISTS", f"Ya existe un proveedor con el código {code}.", status_code=409)
    if db.scalar(select(Supplier.id).where(func.lower(Supplier.name) == name.lower())) is not None:
        raise AppError("SUPPLIER_NAME_EXISTS", f"Ya existe un proveedor llamado {name}.", status_code=409)

    sup = Supplier(
        code=code,
        name=name,
        phone=payload.phone.strip() if payload.phone else None,
        email=payload.email.strip() if payload.email else None,
        notes=payload.notes.strip() if payload.notes else None,
        is_active=True,
    )
    db.add(sup)
    db.commit()
    db.refresh(sup)
    return sup


@router.patch("/suppliers/{supplier_id}")
def patch_supplier(
    supplier_id: uuid.UUID,
    payload: SupplierUpdate,
    user: UserProfile = Depends(require_admin_or_owner),
    db: Session = Depends(get_db),
) -> dict:
    data = payload.model_dump(exclude_unset=True)
    sup, renamed_materials = update_supplier_and_propagate(
        db,
        supplier_id,
        code=data.get("code"),
        name=data.get("name"),
        phone=data.get("phone"),
        email=data.get("email"),
        notes=data.get("notes"),
        is_active=data.get("is_active"),
        user=user,
    )
    out = SupplierOut.model_validate(sup).model_dump(mode="json")
    out["renamed_materials_count"] = renamed_materials
    return out


@router.delete("/suppliers/{supplier_id}")
def deactivate_supplier(
    supplier_id: uuid.UUID,
    _user: UserProfile = Depends(require_admin_or_owner),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    sup = db.get(Supplier, supplier_id)
    if sup is None:
        raise AppError("SUPPLIER_NOT_FOUND", "El proveedor no fue encontrado.", status_code=404)
    sup.is_active = False
    db.commit()
    return {"deactivated": True, "message": f"Proveedor {sup.code} — {sup.name} desactivado."}


@router.get("/catalog/code-history", response_model=list[CodeChangeLogOut])
def list_code_change_history(
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[CodeChangeLog]:
    return list(
        db.scalars(select(CodeChangeLog).order_by(CodeChangeLog.changed_at.desc()).limit(200)).all()
    )
