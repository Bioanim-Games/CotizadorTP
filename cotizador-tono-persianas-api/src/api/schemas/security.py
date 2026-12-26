"""Pydantic v2 schemas for DB-backed authentication, profile password changes, and the Hidden User Vault."""

from datetime import datetime
from typing import Literal
import uuid

from pydantic import BaseModel, ConfigDict, Field

from api.models.enums import UserRole
from api.schemas.core import UserProfileOut


class AuthStatusOut(BaseModel):
    auth_enforce_passwords: bool
    totp_feature_enabled: bool = False
    has_users: bool


class LoginRequest(BaseModel):
    email: str | None = None
    password: str | None = None


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserProfileOut
    transition_mode: bool


class ChangePasswordRequest(BaseModel):
    current_password: str | None = None
    new_password: str = Field(..., min_length=1)


class VaultStatusOut(BaseModel):
    configured: bool
    is_locked: bool
    locked_until: datetime | None = None


class VaultSetupRequest(BaseModel):
    master_password: str = Field(..., min_length=1)


class VaultUnlockRequest(BaseModel):
    mode: Literal["master", "owner"] = "master"
    master_password: str | None = None
    owner_password: str | None = None


class VaultUnlockResponse(BaseModel):
    vault_token: str
    expires_at: datetime
    actor_source: Literal["MASTER_PASSWORD", "OWNER_SESSION"]


class VaultUserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    full_name: str
    role: UserRole
    operator_code: str
    is_active: bool
    has_password: bool
    must_change_password: bool
    totp_enabled: bool
    failed_login_attempts: int
    locked_until: datetime | None = None
    last_login_at: datetime | None = None
    password_updated_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class VaultUserCreateRequest(BaseModel):
    email: str = Field(..., min_length=3)
    full_name: str = Field(..., min_length=2)
    role: UserRole
    operator_code: str = Field(..., min_length=2, max_length=4)
    password: str = Field(..., min_length=1)
    must_change_password: bool = False


class VaultUserUpdateRequest(BaseModel):
    email: str | None = Field(default=None, min_length=3)
    full_name: str | None = Field(default=None, min_length=2)
    role: UserRole | None = None
    operator_code: str | None = Field(default=None, min_length=2, max_length=4)
    is_active: bool | None = None
    new_password: str | None = None
    must_change_password: bool | None = None


class RotateMasterPasswordRequest(BaseModel):
    current_master_password: str = Field(..., min_length=1)
    new_master_password: str = Field(..., min_length=1)


class VaultAuditLogOut(BaseModel):
    id: uuid.UUID
    event_type: str
    actor_user_id: uuid.UUID | None = None
    actor_name: str | None = None
    target_user_id: uuid.UUID | None = None
    target_name: str | None = None
    details_json: dict
    created_at: datetime
