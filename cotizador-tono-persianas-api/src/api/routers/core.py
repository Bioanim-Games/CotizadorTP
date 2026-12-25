"""Core endpoints: health, authenticated profile, business settings, and clients."""

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from api.core.auth import ensure_all_dev_users, get_current_user, require_owner
from api.core.config import get_settings
from api.core.database import get_db
from api.core.errors import AppError
from api.models.core import Client, PaymentInstallmentPlan, UserProfile
from api.schemas.core import (
    BusinessSettingsOut,
    BusinessSettingsUpdate,
    ClientCreate,
    ClientOut,
    ClientUpdate,
    InstallmentPlanOut,
    UserProfileOut,
)
from api.services.seed_service import ensure_default_settings

router = APIRouter(prefix="/api/v1", tags=["core"])


@router.get("/health")
def health_check(db: Session = Depends(get_db)) -> dict:
    db.execute(text("SELECT 1"))
    storage_dir = get_settings().pdf_storage_path
    return {
        "status": "ok",
        "brand": "Toño Persianas",
        "pdf_storage_ready": storage_dir.exists() and storage_dir.is_dir(),
    }


@router.get("/auth/me", response_model=UserProfileOut)
def get_me(user: UserProfile = Depends(get_current_user)) -> UserProfile:
    return user


@router.get("/users", response_model=list[UserProfileOut])
def list_users(
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[UserProfile]:
    if get_settings().auth_dev_mode:
        ensure_all_dev_users(db)
    return list(
        db.scalars(
            select(UserProfile)
            .where(UserProfile.is_active.is_(True))
            .order_by(UserProfile.full_name)
        ).all()
    )


@router.get("/settings", response_model=BusinessSettingsOut)
def read_settings(
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BusinessSettingsOut:
    settings = ensure_default_settings(db)
    plans = list(
        db.scalars(select(PaymentInstallmentPlan).order_by(PaymentInstallmentPlan.display_order)).all()
    )
    out = BusinessSettingsOut.model_validate(settings)
    out.installment_plans = [InstallmentPlanOut.model_validate(p) for p in plans]
    return out


@router.patch("/settings", response_model=BusinessSettingsOut)
def update_settings(
    payload: BusinessSettingsUpdate,
    _owner: UserProfile = Depends(require_owner),
    db: Session = Depends(get_db),
) -> BusinessSettingsOut:
    settings = ensure_default_settings(db)
    data = payload.model_dump(exclude_unset=True, exclude={"installment_plans"})
    for key, value in data.items():
        setattr(settings, key, value)

    if payload.installment_plans is not None:
        existing = {p.months: p for p in db.scalars(select(PaymentInstallmentPlan)).all()}
        for item in payload.installment_plans:
            plan = existing.get(item.months)
            if plan is None:
                db.add(PaymentInstallmentPlan(**item.model_dump()))
            else:
                plan.label = item.label
                plan.commission_rate = item.commission_rate
                plan.is_active = item.is_active
                plan.display_order = item.display_order

    db.commit()
    db.refresh(settings)
    plans = list(
        db.scalars(select(PaymentInstallmentPlan).order_by(PaymentInstallmentPlan.display_order)).all()
    )
    out = BusinessSettingsOut.model_validate(settings)
    out.installment_plans = [InstallmentPlanOut.model_validate(p) for p in plans]
    return out


@router.get("/clients", response_model=list[ClientOut])
def list_clients(
    q: str | None = None,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[Client]:
    stmt = select(Client).order_by(Client.full_name)
    if q:
        stmt = stmt.where(Client.full_name.ilike(f"%{q.strip()}%"))
    return list(db.scalars(stmt).all())


@router.post("/clients", response_model=ClientOut, status_code=201)
def create_client(
    payload: ClientCreate,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Client:
    client = Client(**payload.model_dump(), created_by=user.id)
    db.add(client)
    db.commit()
    db.refresh(client)
    return client


@router.patch("/clients/{client_id}", response_model=ClientOut)
def update_client(
    client_id: uuid.UUID,
    payload: ClientUpdate,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Client:
    client = db.get(Client, client_id)
    if client is None:
        raise AppError("CLIENT_NOT_FOUND", "El cliente no fue encontrado.", status_code=404)
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(client, k, v)
    db.commit()
    db.refresh(client)
    return client
