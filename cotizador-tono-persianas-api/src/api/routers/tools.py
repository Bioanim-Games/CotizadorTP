"""Tool inventory, custody, and operational status endpoints."""

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from api.core.auth import get_current_user
from api.core.database import get_db
from api.models.catalog import Tool, ToolCustodyLog
from api.models.core import UserProfile
from api.schemas.catalog import (
    ToolCreate,
    ToolCustodyCreate,
    ToolCustodyLogOut,
    ToolOut,
    ToolStatusUpdate,
)
from api.services.inventory_service import record_tool_custody, update_tool_status

router = APIRouter(prefix="/api/v1", tags=["tools"])


@router.get("/tools", response_model=list[ToolOut])
def list_tools(
    _user: UserProfile = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[Tool]:
    return list(db.scalars(select(Tool).where(Tool.is_active.is_(True)).order_by(Tool.code)).all())


@router.post("/tools", response_model=ToolOut, status_code=201)
def create_tool(
    payload: ToolCreate,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Tool:
    tool = Tool(
        code=payload.code.strip().upper(),
        name=payload.name.strip(),
        serial_number=payload.serial_number,
        condition_notes=payload.condition_notes,
        status=payload.status,
    )
    db.add(tool)
    db.commit()
    db.refresh(tool)
    return tool


@router.post("/tools/{tool_id}/custody", response_model=ToolCustodyLogOut, status_code=201)
def change_tool_custody(
    tool_id: uuid.UUID,
    payload: ToolCustodyCreate,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ToolCustodyLog:
    _tool, log = record_tool_custody(db, tool_id, payload, user)
    return log


@router.patch("/tools/{tool_id}/status", response_model=ToolOut)
def patch_tool_status(
    tool_id: uuid.UUID,
    payload: ToolStatusUpdate,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Tool:
    return update_tool_status(db, tool_id, payload, user)


@router.get("/tools/{tool_id}/custody", response_model=list[ToolCustodyLogOut])
def list_tool_custody(
    tool_id: uuid.UUID,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ToolCustodyLog]:
    return list(
        db.scalars(
            select(ToolCustodyLog)
            .where(ToolCustodyLog.tool_id == tool_id)
            .order_by(ToolCustodyLog.created_at.desc())
        ).all()
    )
