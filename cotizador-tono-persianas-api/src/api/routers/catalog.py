"""Catalog, roll widths, purchases, effective pricing, and inventory movements endpoints."""

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select, update
from sqlalchemy.orm import Session, selectinload

from api.core.auth import get_current_user
from api.core.database import get_db
from api.core.errors import AppError
from api.models.catalog import (
    CodeChangeLog,
    FabricCategory,
    FinalProduct,
    InventoryMovement,
    Material,
    MaterialRollWidth,
    PurchaseRecord,
)
from api.models.core import PaymentInstallmentPlan, UserProfile
from api.models.enums import MaterialType
from api.models.quoter import BomTemplate
from api.schemas.catalog import (
    CodeChangeLogOut,
    EffectivePriceOut,
    FabricCategoryCreate,
    FabricCategoryOut,
    FinalProductCreate,
    FinalProductOut,
    InventoryMovementCreate,
    InventoryMovementOut,
    MaterialCreate,
    MaterialOut,
    MaterialUpdate,
    PurchaseCreate,
    PurchaseOut,
    RollWidthCreate,
    RollWidthOut,
    SupplierOut,
)
from api.schemas.core import BusinessSettingsOut, InstallmentPlanOut
from api.services.inventory_service import (
    register_inventory_movement,
    register_purchase,
)
from api.services.pricing_service import get_effective_prices_map
from api.services.seed_service import ensure_default_settings
from api.services.supplier_service import ensure_suppliers_seeded, record_code_change

router = APIRouter(prefix="/api/v1", tags=["catalog-inventory"])


@router.get("/catalog/categories", response_model=list[FabricCategoryOut])
def list_categories(
    _user: UserProfile = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[FabricCategory]:
    ensure_default_settings(db)
    return list(db.scalars(select(FabricCategory).order_by(FabricCategory.display_order)).all())


@router.post("/catalog/categories", response_model=FabricCategoryOut, status_code=201)
def create_category(
    payload: FabricCategoryCreate,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FabricCategory:
    cat = FabricCategory(code=payload.code.upper(), name=payload.name, display_order=payload.display_order)
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return cat


@router.get("/catalog/products", response_model=list[FinalProductOut])
def list_products(
    _user: UserProfile = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[FinalProduct]:
    return list(
        db.scalars(
            select(FinalProduct).where(FinalProduct.is_active.is_(True)).order_by(FinalProduct.product_code)
        ).all()
    )


@router.post("/catalog/products", response_model=FinalProductOut, status_code=201)
def create_product(
    payload: FinalProductCreate,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FinalProduct:
    data = payload.model_dump()
    data["product_code"] = data["product_code"].strip().upper()
    prod = FinalProduct(**data)
    db.add(prod)
    db.commit()
    db.refresh(prod)
    return prod


@router.get("/catalog/materials", response_model=list[MaterialOut])
def list_materials(
    material_type: MaterialType | None = None,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MaterialOut]:
    stmt = select(Material).options(selectinload(Material.roll_widths)).order_by(Material.internal_code, Material.name)
    if material_type is not None:
        stmt = stmt.where(Material.material_type == material_type)
    materials = list(db.scalars(stmt).all())
    prices = get_effective_prices_map(db, [m.id for m in materials])
    results: list[MaterialOut] = []
    for mat in materials:
        out = MaterialOut.model_validate(mat)
        out.effective_price = prices.get(mat.id)
        results.append(out)
    return results


@router.post("/catalog/materials", response_model=MaterialOut, status_code=201)
def create_material(
    payload: MaterialCreate,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MaterialOut:
    data = payload.model_dump(exclude={"roll_widths_cm"})
    data["internal_code"] = data["internal_code"].strip().upper()
    mat = Material(**data)
    db.add(mat)
    db.flush()
    for idx, width_cm in enumerate(payload.roll_widths_cm, start=1):
        db.add(MaterialRollWidth(material_id=mat.id, roll_width_cm=width_cm, display_order=idx))
    db.commit()
    db.refresh(mat)
    out = MaterialOut.model_validate(mat)
    out.effective_price = get_effective_prices_map(db, [mat.id]).get(mat.id)
    return out


@router.patch("/catalog/materials/{material_id}", response_model=MaterialOut)
def update_material(
    material_id: uuid.UUID,
    payload: MaterialUpdate,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MaterialOut:
    mat = db.get(Material, material_id)
    if mat is None:
        raise AppError("MATERIAL_NOT_FOUND", "El material no existe.", status_code=404)
    old_code = mat.internal_code
    data = payload.model_dump(exclude_unset=True)
    if "internal_code" in data and data["internal_code"]:
        data["internal_code"] = data["internal_code"].strip().upper()
    if "supplier_name" in data and isinstance(data["supplier_name"], str):
        data["supplier_name"] = data["supplier_name"].strip() or None
    for k, v in data.items():
        setattr(mat, k, v)
    if mat.internal_code != old_code:
        db.execute(
            update(PurchaseRecord)
            .where(PurchaseRecord.material_id == mat.id)
            .values(internal_code_snapshot=mat.internal_code, item_description_snapshot=mat.name)
        )
        record_code_change(
            db,
            entity_type="MATERIAL",
            entity_id=mat.id,
            old_code=old_code,
            new_code=mat.internal_code,
            reason="Código editado manualmente en inventario",
            user=user,
        )
    db.commit()
    db.refresh(mat)
    out = MaterialOut.model_validate(mat)
    out.effective_price = get_effective_prices_map(db, [mat.id]).get(mat.id)
    return out


@router.post("/catalog/materials/{material_id}/roll-widths", response_model=RollWidthOut, status_code=201)
def add_roll_width(
    material_id: uuid.UUID,
    payload: RollWidthCreate,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MaterialRollWidth:
    if db.get(Material, material_id) is None:
        raise AppError("MATERIAL_NOT_FOUND", "El material no existe.", status_code=404)
    rw = MaterialRollWidth(
        material_id=material_id, roll_width_cm=payload.roll_width_cm, display_order=payload.display_order
    )
    db.add(rw)
    db.commit()
    db.refresh(rw)
    return rw


@router.delete("/catalog/materials/{material_id}/roll-widths/{roll_width_id}", status_code=204)
def delete_roll_width(
    material_id: uuid.UUID,
    roll_width_id: uuid.UUID,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    rw = db.get(MaterialRollWidth, roll_width_id)
    if rw is None or rw.material_id != material_id:
        raise AppError("ROLL_WIDTH_NOT_FOUND", "El ancho de rollo no fue encontrado.", status_code=404)
    db.delete(rw)
    db.commit()


@router.get("/pricing/effective", response_model=list[EffectivePriceOut])
def list_effective_prices(
    _user: UserProfile = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[EffectivePriceOut]:
    return list(get_effective_prices_map(db).values())


@router.get("/catalog/sync-bundle")
def get_offline_sync_bundle(
    _user: UserProfile = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict:
    """Single read-only snapshot cached in IndexedDB (Dexie) for offline PWA operation."""
    settings = ensure_default_settings(db)
    plans = list(
        db.scalars(
            select(PaymentInstallmentPlan)
            .where(PaymentInstallmentPlan.is_active.is_(True))
            .order_by(PaymentInstallmentPlan.display_order)
        ).all()
    )
    settings_out = BusinessSettingsOut.model_validate(settings)
    settings_out.installment_plans = [InstallmentPlanOut.model_validate(p) for p in plans]

    categories = list(
        db.scalars(
            select(FabricCategory).where(FabricCategory.is_active.is_(True)).order_by(FabricCategory.display_order)
        ).all()
    )
    materials = list(
        db.scalars(
            select(Material).options(selectinload(Material.roll_widths)).where(Material.is_active.is_(True))
        ).all()
    )
    prices = get_effective_prices_map(db, [m.id for m in materials])
    mat_outs = []
    for mat in materials:
        out = MaterialOut.model_validate(mat)
        out.effective_price = prices.get(mat.id)
        mat_outs.append(out.model_dump(mode="json"))

    products = list(
        db.scalars(
            select(FinalProduct).where(FinalProduct.is_active.is_(True)).order_by(FinalProduct.product_code)
        ).all()
    )
    templates = list(
        db.scalars(select(BomTemplate).options(selectinload(BomTemplate.items)).where(BomTemplate.is_active.is_(True))).all()
    )
    suppliers = ensure_suppliers_seeded(db)
    code_history = list(
        db.scalars(select(CodeChangeLog).order_by(CodeChangeLog.changed_at.desc()).limit(200)).all()
    )
    return {
        "settings": settings_out.model_dump(mode="json"),
        "categories": [FabricCategoryOut.model_validate(c).model_dump(mode="json") for c in categories],
        "products": [FinalProductOut.model_validate(p).model_dump(mode="json") for p in products],
        "materials": mat_outs,
        "suppliers": [SupplierOut.model_validate(s).model_dump(mode="json") for s in suppliers],
        "code_history": [CodeChangeLogOut.model_validate(h).model_dump(mode="json") for h in code_history],
        "bom_templates": [
            {
                "id": str(t.id),
                "code": t.code,
                "name": t.name,
                "fabric_category_id": str(t.fabric_category_id) if t.fabric_category_id else None,
                "is_master": t.is_master,
                "items": [
                    {
                        "id": str(it.id),
                        "material_id": str(it.material_id),
                        "calc_rule": it.calc_rule.value,
                        "quantity_factor": str(it.quantity_factor),
                        "is_required": it.is_required,
                        "sort_order": it.sort_order,
                    }
                    for it in t.items
                ],
            }
            for t in templates
        ],
    }


@router.get("/purchases", response_model=list[PurchaseOut])
def list_purchases(
    material_id: uuid.UUID | None = None,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[PurchaseRecord]:
    stmt = select(PurchaseRecord).order_by(PurchaseRecord.purchased_at.desc())
    if material_id is not None:
        stmt = stmt.where(PurchaseRecord.material_id == material_id)
    return list(db.scalars(stmt).all())


@router.post("/purchases", response_model=PurchaseOut, status_code=201)
def create_purchase(
    payload: PurchaseCreate,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PurchaseRecord:
    return register_purchase(db, payload, user)


@router.get("/inventory/movements", response_model=list[InventoryMovementOut])
def list_movements(
    material_id: uuid.UUID | None = None,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[InventoryMovement]:
    stmt = select(InventoryMovement).order_by(InventoryMovement.created_at.desc())
    if material_id is not None:
        stmt = stmt.where(InventoryMovement.material_id == material_id)
    return list(db.scalars(stmt).all())


@router.post("/inventory/movements", response_model=InventoryMovementOut, status_code=201)
def create_movement(
    payload: InventoryMovementCreate,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> InventoryMovement:
    return register_inventory_movement(db, payload, user)
