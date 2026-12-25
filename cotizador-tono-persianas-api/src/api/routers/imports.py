"""Safe Spreadsheet Mass Uploader endpoints (.xlsx / .csv)."""

from fastapi import APIRouter, Depends, File, Response, UploadFile
from sqlalchemy.orm import Session

from api.core.auth import require_owner
from api.core.database import get_db
from api.models.core import UserProfile
from api.schemas.imports import ImportApplyOut, ImportApplyRequest, ImportPreviewOut
from api.services.import_apply_service import apply_spreadsheet_import
from api.services.import_parser import build_spanish_template_xlsx
from api.services.import_preview_service import preview_spreadsheet_import

router = APIRouter(prefix="/api/v1/imports", tags=["imports"])


@router.get("/template")
def download_template(_owner: UserProfile = Depends(require_owner)) -> Response:
    content = build_spanish_template_xlsx()
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": 'attachment; filename="Plantilla_Importacion_Tono_Persianas.xlsx"'
        },
    )


@router.post("/preview", response_model=ImportPreviewOut)
async def preview_import(
    file: UploadFile = File(...),
    owner: UserProfile = Depends(require_owner),
    db: Session = Depends(get_db),
) -> ImportPreviewOut:
    content = await file.read()
    return preview_spreadsheet_import(db, file.filename or "archivo.xlsx", content, owner)


@router.post("/apply", response_model=ImportApplyOut)
def apply_import(
    payload: ImportApplyRequest,
    owner: UserProfile = Depends(require_owner),
    db: Session = Depends(get_db),
) -> ImportApplyOut:
    return apply_spreadsheet_import(db, payload, owner)
