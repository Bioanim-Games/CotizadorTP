"""Hidden User Vault routes: setup, unlock, user management, master password rotation, and audit logs."""

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from api.core.auth import VaultSession, get_optional_current_user, require_vault_session
from api.core.database import get_db
from api.models.core import UserProfile
from api.schemas.security import (
    RotateMasterPasswordRequest,
    VaultAuditLogOut,
    VaultSetupRequest,
    VaultStatusOut,
    VaultUnlockRequest,
    VaultUnlockResponse,
    VaultUserCreateRequest,
    VaultUserOut,
    VaultUserUpdateRequest,
)
from api.services.vault_service import (
    create_vault_user,
    get_vault_status,
    list_vault_audit_logs,
    list_vault_users,
    rotate_master_password,
    setup_vault,
    unlock_vault,
    unlock_vault_user,
    update_vault_user,
)

router = APIRouter(prefix="/api/v1/vault", tags=["vault"])


@router.get("/status", response_model=VaultStatusOut)
def read_vault_status(db: Session = Depends(get_db)) -> VaultStatusOut:
    return get_vault_status(db)


@router.post("/setup", response_model=VaultUnlockResponse, status_code=201)
def post_vault_setup(
    payload: VaultSetupRequest,
    db: Session = Depends(get_db),
) -> VaultUnlockResponse:
    return setup_vault(db, payload)


@router.post("/unlock", response_model=VaultUnlockResponse)
def post_vault_unlock(
    payload: VaultUnlockRequest,
    current_user: UserProfile | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> VaultUnlockResponse:
    return unlock_vault(db, payload, current_user)


@router.get("/users", response_model=list[VaultUserOut])
def get_vault_users(
    _session: VaultSession = Depends(require_vault_session),
    db: Session = Depends(get_db),
) -> list[VaultUserOut]:
    return list_vault_users(db)


@router.post("/users", response_model=VaultUserOut, status_code=201)
def post_vault_user(
    payload: VaultUserCreateRequest,
    session: VaultSession = Depends(require_vault_session),
    db: Session = Depends(get_db),
) -> VaultUserOut:
    return create_vault_user(db, payload, session)


@router.patch("/users/{user_id}", response_model=VaultUserOut)
def patch_vault_user(
    user_id: uuid.UUID,
    payload: VaultUserUpdateRequest,
    session: VaultSession = Depends(require_vault_session),
    db: Session = Depends(get_db),
) -> VaultUserOut:
    return update_vault_user(db, user_id, payload, session)


@router.post("/users/{user_id}/unlock", response_model=VaultUserOut)
def post_vault_unlock_user(
    user_id: uuid.UUID,
    session: VaultSession = Depends(require_vault_session),
    db: Session = Depends(get_db),
) -> VaultUserOut:
    return unlock_vault_user(db, user_id, session)


@router.post("/rotate-master-password")
def post_rotate_master_password(
    payload: RotateMasterPasswordRequest,
    session: VaultSession = Depends(require_vault_session),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    return rotate_master_password(db, payload, session)


@router.get("/audit-logs", response_model=list[VaultAuditLogOut])
def get_vault_audit_logs(
    target_user_id: uuid.UUID | None = None,
    limit: int = 100,
    _session: VaultSession = Depends(require_vault_session),
    db: Session = Depends(get_db),
) -> list[VaultAuditLogOut]:
    return list_vault_audit_logs(db, limit=limit, target_user_id=target_user_id)
