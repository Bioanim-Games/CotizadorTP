"""FinalProduct admin CRUD (PATCH/DELETE) and idempotent insumo code migration endpoints."""

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from api.core.auth import require_admin_or_owner
from api.core.database import get_db
from api.core.errors import AppError
from api.models.catalog import FinalProduct, Material
from api.models.core import UserProfile
from api.models.quoter import QuoteBlind
from api.schemas.catalog import FinalProductOut, FinalProductUpdate
from api.services.insumo_code_service import migrate_legacy_insumo_codes_in_session
from api.services.supplier_service import record_code_change

router = APIRouter(prefix="/api/v1", tags=["catalog-products"])


@router.patch("/catalog/products/{product_id}", response_model=FinalProductOut)
def update_product(
    product_id: uuid.UUID,
    payload: FinalProductUpdate,
    user: UserProfile = Depends(require_admin_or_owner),
    db: Session = Depends(get_db),
) -> FinalProduct:
    prod = db.get(FinalProduct, product_id)
    if prod is None:
        raise AppError("PRODUCT_NOT_FOUND", "El producto final no fue encontrado.", status_code=404)

    old_code = prod.product_code
    data = payload.model_dump(exclude_unset=True)
    if "product_code" in data and data["product_code"]:
        new_code = data["product_code"].strip().upper()
        conflict = db.scalar(
            select(FinalProduct.id).where(FinalProduct.product_code == new_code, FinalProduct.id != product_id)
        )
        if conflict is not None:
            raise AppError(
                "PRODUCT_CODE_EXISTS",
                f"Ya existe otro producto final con el código {new_code}.",
                status_code=409,
            )
        data["product_code"] = new_code

    for k, v in data.items():
        setattr(prod, k, v.strip() if isinstance(v, str) else v)

    if prod.product_code != old_code:
        record_code_change(
            db,
            entity_type="PRODUCT",
            entity_id=prod.id,
            old_code=old_code,
            new_code=prod.product_code,
            reason="Código de producto final actualizado",
            user=user,
        )

    db.commit()
    db.refresh(prod)
    return prod


@router.delete("/catalog/products/{product_id}")
def delete_product(
    product_id: uuid.UUID,
    _user: UserProfile = Depends(require_admin_or_owner),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    prod = db.get(FinalProduct, product_id)
    if prod is None:
        raise AppError("PRODUCT_NOT_FOUND", "El producto final no fue encontrado.", status_code=404)

    has_materials = db.scalar(select(Material.id).where(Material.product_id == product_id).limit(1))
    has_quotes = db.scalar(select(QuoteBlind.id).where(QuoteBlind.product_id == product_id).limit(1))

    if has_materials or has_quotes:
        prod.is_active = False
        db.commit()
        return {
            "deleted": False,
            "deactivated": True,
            "message": f"El producto {prod.product_code} tiene telas o cotizaciones asociadas; se desactivó correctamente.",
        }

    db.delete(prod)
    db.commit()
    return {
        "deleted": True,
        "deactivated": False,
        "message": f"El producto {prod.product_code} fue eliminado permanentemente.",
    }


@router.post("/catalog/materials/migrate-insumo-codes")
def migrate_insumo_codes_endpoint(
    _user: UserProfile = Depends(require_admin_or_owner),
    db: Session = Depends(get_db),
) -> dict[str, int]:
    updated = migrate_legacy_insumo_codes_in_session(db)
    return {"updated": updated}
