"""Quoter, BOM Templates, Modo Rápido, Lifecycle, Ownership, Clone, PDF, and Yearly Stats endpoints."""

from datetime import datetime, timezone
import uuid

from fastapi import APIRouter, Depends, File, Form, Response, UploadFile
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from api.core.auth import get_current_user, require_admin_or_owner
from api.core.database import get_db
from api.models.core import UserProfile
from api.models.enums import QuoteStatus
from api.models.quoter import BomTemplate, Quote
from api.schemas.quoter import (
    BomTemplateCreate,
    BomTemplateOut,
    BomTemplateUpdate,
    QuickQuoteRequest,
    QuickQuoteResponse,
    QuoteOwnerReassignRequest,
    QuotePdfOut,
    QuotePdfRequest,
    QuoteTransitionRequest,
    QuoteUpsertIn,
    QuoteYearlyStatsOut,
    RepairPatternsResponseOut,
)
from api.services.bom_service import create_bom_template, delete_bom_template, update_bom_template
from api.services.repair_patterns_service import analyze_rep_repair_patterns
from api.services.pdf_service import (
    generate_and_archive_server_pdf,
    read_latest_archived_pdf,
    store_offline_fallback_pdf,
)
from api.services.quick_quote_service import estimate_quick_quote
from api.services.quote_calculator import calculate_quote_preview
from api.services.quote_lifecycle_service import (
    clone_quote,
    create_quote,
    delete_quote_draft,
    finalize_quote_folio,
    get_quote_full,
    get_yearly_quote_stats,
    reassign_quote_owner,
    restore_cancelled_quote,
    transition_quote_status,
    update_quote,
)
from api.services.quote_serializer import serialize_quote

router = APIRouter(prefix="/api/v1", tags=["quoter"])


@router.get("/bom-templates", response_model=list[BomTemplateOut])
def list_bom_templates(
    include_inactive: bool = False,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[BomTemplate]:
    stmt = select(BomTemplate).options(selectinload(BomTemplate.items)).order_by(BomTemplate.code)
    if not include_inactive:
        stmt = stmt.where(BomTemplate.is_active.is_(True))
    return list(db.scalars(stmt).all())


@router.post("/bom-templates", response_model=BomTemplateOut, status_code=201)
def create_template(
    payload: BomTemplateCreate,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BomTemplate:
    return create_bom_template(db, payload, user)


@router.patch("/bom-templates/{template_id}", response_model=BomTemplateOut)
def patch_template(
    template_id: uuid.UUID,
    payload: BomTemplateUpdate,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BomTemplate:
    return update_bom_template(db, template_id, payload)


@router.get("/bom-templates/repair-patterns", response_model=RepairPatternsResponseOut)
def get_repair_patterns(
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RepairPatternsResponseOut:
    return analyze_rep_repair_patterns(db)


@router.delete("/bom-templates/{template_id}")
def remove_template(
    template_id: uuid.UUID,
    _user: UserProfile = Depends(require_admin_or_owner),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    return delete_bom_template(db, template_id)


@router.post("/quick-quote/estimate", response_model=QuickQuoteResponse)
def quick_quote_estimate(
    payload: QuickQuoteRequest,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> QuickQuoteResponse:
    return estimate_quick_quote(db, payload)


@router.get("/quotes/stats/yearly", response_model=QuoteYearlyStatsOut)
def yearly_stats(
    year: int | None = None,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> QuoteYearlyStatsOut:
    target_year = year or datetime.now(timezone.utc).year
    return get_yearly_quote_stats(db, target_year)


@router.post("/quotes/calculate")
def preview_quote_calculation(
    payload: QuoteUpsertIn,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return calculate_quote_preview(db, payload)


@router.get("/quotes")
def list_quotes(
    status: QuoteStatus | None = None,
    year: int | None = None,
    owner_user_id: uuid.UUID | None = None,
    q: str | None = None,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    stmt = (
        select(Quote)
        .options(
            selectinload(Quote.owner),
            selectinload(Quote.blinds),
            selectinload(Quote.bom_items),
            selectinload(Quote.service_items),
            selectinload(Quote.override_logs),
            selectinload(Quote.pdfs),
        )
        .order_by(Quote.created_at.desc(), Quote.updated_at.desc())
    )
    if status is not None:
        stmt = stmt.where(Quote.status == status)
    if year is not None:
        stmt = stmt.where(Quote.folio_year == year)
    if owner_user_id is not None:
        stmt = stmt.where(Quote.owner_user_id == owner_user_id)
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Quote.client_name_snapshot.ilike(pattern),
                Quote.folio_display.ilike(pattern),
                Quote.client_phone_snapshot.ilike(pattern),
            )
        )
    return [serialize_quote(row) for row in db.scalars(stmt).all()]


@router.get("/quotes/{quote_id}")
def read_quote(
    quote_id: uuid.UUID,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return serialize_quote(get_quote_full(db, quote_id))


@router.post("/quotes", status_code=201)
def create_quote_endpoint(
    payload: QuoteUpsertIn,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return serialize_quote(create_quote(db, payload, user))


@router.patch("/quotes/{quote_id}")
def update_quote_endpoint(
    quote_id: uuid.UUID,
    payload: QuoteUpsertIn,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return serialize_quote(update_quote(db, quote_id, payload, user))


@router.delete("/quotes/{quote_id}", status_code=204)
def delete_quote_endpoint(
    quote_id: uuid.UUID,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    delete_quote_draft(db, quote_id, user)
    return Response(status_code=204)


@router.patch("/quotes/{quote_id}/owner")
def reassign_quote_owner_endpoint(
    quote_id: uuid.UUID,
    payload: QuoteOwnerReassignRequest,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return serialize_quote(reassign_quote_owner(db, quote_id, payload.owner_user_id, user))


@router.post("/quotes/{quote_id}/finalize")
def finalize_quote_endpoint(
    quote_id: uuid.UUID,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return serialize_quote(finalize_quote_folio(db, quote_id, user))


@router.post("/quotes/{quote_id}/transition")
def transition_quote_endpoint(
    quote_id: uuid.UUID,
    payload: QuoteTransitionRequest,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return serialize_quote(transition_quote_status(db, quote_id, payload.target_status, user))


@router.post("/quotes/{quote_id}/restore")
def restore_quote_endpoint(
    quote_id: uuid.UUID,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return serialize_quote(restore_cancelled_quote(db, quote_id, user))


@router.post("/quotes/{quote_id}/clone", status_code=201)
def clone_quote_endpoint(
    quote_id: uuid.UUID,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return serialize_quote(clone_quote(db, quote_id, user))


@router.post("/quotes/{quote_id}/pdf")
def generate_quote_pdf(
    quote_id: uuid.UUID,
    payload: QuotePdfRequest,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    pdf_bytes, record = generate_and_archive_server_pdf(
        db, quote_id, payload.confirm_manual_overrides, user
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{record.folio_display_snapshot}.pdf"',
            "X-Folio-Display": record.folio_display_snapshot,
            "X-Pdf-Id": str(record.id),
        },
    )


@router.post("/quotes/{quote_id}/pdf/upload", response_model=QuotePdfOut, status_code=201)
async def upload_fallback_pdf(
    quote_id: uuid.UUID,
    file: UploadFile = File(...),
    confirm_manual_overrides: bool = Form(default=False),
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> QuotePdfOut:
    content = await file.read()
    record = store_offline_fallback_pdf(db, quote_id, content, confirm_manual_overrides, user)
    return QuotePdfOut.model_validate(record)


@router.get("/quotes/{quote_id}/pdf")
def download_latest_pdf(
    quote_id: uuid.UUID,
    _user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    pdf_bytes, record = read_latest_archived_pdf(db, quote_id)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{record.folio_display_snapshot}.pdf"'},
    )
