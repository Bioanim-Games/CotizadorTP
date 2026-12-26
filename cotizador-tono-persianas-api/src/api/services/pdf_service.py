"""Primary WeasyPrint PDF generation, 1:1 App Preview parity, multi-page cumulative subtotals, and archival."""

import base64
from datetime import datetime
from decimal import Decimal
from functools import lru_cache
from pathlib import Path
from typing import Any
import uuid

from jinja2 import Environment, FileSystemLoader, select_autoescape
from sqlalchemy import select
from sqlalchemy.orm import Session
import weasyprint

from api.core.errors import AppError
from api.models.core import UserProfile, utcnow
from api.models.enums import PdfSourceType, QuoteStatus
from api.models.quoter import QuotePdf
from api.services.pdf_storage import PdfStorageProvider, get_pdf_storage
from api.services.quote_lifecycle_service import assign_yearly_sequence_if_missing, get_quote_full
from api.services.quote_permissions import assert_can_manage_quote
from api.services.seed_service import ensure_default_settings

SPANISH_DAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]
SPANISH_MONTHS = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]

MAX_UNITS_SINGLE_PAGE = 9.0
MAX_UNITS_INTERMEDIATE_PAGE = 14.0
MAX_UNITS_FINAL_PAGE = 9.0

TEMPLATE_DIR = Path(__file__).resolve().parent.parent / "templates" / "pdf"
ASSETS_DIR = TEMPLATE_DIR / "assets"
_jinja_env = Environment(
    loader=FileSystemLoader(str(TEMPLATE_DIR)),
    autoescape=select_autoescape(["html", "xml"]),
)


@lru_cache(maxsize=4)
def _load_asset_data_uri(filename: str, mime: str) -> str:
    path = ASSETS_DIR / filename
    if not path.exists():
        return ""
    encoded = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{encoded}"


def format_spanish_date(dt: datetime) -> str:
    day_name = SPANISH_DAYS[dt.weekday()]
    month_name = SPANISH_MONTHS[dt.month - 1]
    return f"{day_name}, {dt.day} de {month_name} de {dt.year}"


def _format_tax_rate_pct(rate: Decimal | float) -> str:
    pct = Decimal(str(rate)) * Decimal("100")
    normalized = pct.normalize()
    text = format(normalized, "f")
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return text or "0"


def _build_client_header_text(name: str | None, address: str | None) -> str:
    client_name = (name or "").strip() or "SIN NOMBRE"
    client_addr = (address or "").strip()
    return f"{client_name}, {client_addr}" if client_addr else client_name


def _resolve_observation_lines(observations: str | None, default_obs: list[str] | None) -> list[str]:
    if observations is None:
        return [str(s).strip() for s in (default_obs or []) if str(s).strip()]
    return [line.strip() for line in observations.splitlines() if line.strip()]


def _row_weight(text_desc: str) -> float:
    return 1.3 if len(text_desc or "") > 68 else 1.0


def paginate_quote_rows(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """
    Split combined quote rows (blinds + services) across US Letter landscape pages:
    - If everything fits in 1 sheet (<= 9 weight units), return a single final page.
    - Otherwise, pages 1..N-1 hold up to 14 units and show a cumulative SUBTOTAL ACUMULADO
      (visible rows on page + all previous pages' subtotals), and page N renders the
      remaining rows + full closing totals block.
    """
    if not rows:
        return [
            {
                "page_number": 1,
                "total_pages": 1,
                "is_final_page": True,
                "rows": [],
                "brought_forward": 0.0,
                "page_subtotal": 0.0,
                "cumulative_subtotal": 0.0,
            }
        ]

    total_weight = sum(_row_weight(r["description_full"]) for r in rows)
    if total_weight <= MAX_UNITS_SINGLE_PAGE:
        total_sum = sum(float(r["line_total"]) for r in rows)
        return [
            {
                "page_number": 1,
                "total_pages": 1,
                "is_final_page": True,
                "rows": rows,
                "brought_forward": 0.0,
                "page_subtotal": total_sum,
                "cumulative_subtotal": total_sum,
            }
        ]

    chunks: list[list[dict[str, Any]]] = []
    remaining = list(rows)
    while remaining:
        rem_weight = sum(_row_weight(r["description_full"]) for r in remaining)
        if rem_weight <= MAX_UNITS_FINAL_PAGE:
            chunks.append(remaining)
            break
        page_rows: list[dict[str, Any]] = []
        used = 0.0
        while remaining:
            w = _row_weight(remaining[0]["description_full"])
            if page_rows and used + w > MAX_UNITS_INTERMEDIATE_PAGE:
                break
            page_rows.append(remaining.pop(0))
            used += w
        chunks.append(page_rows)
        # If remaining is empty but the last chunk was larger than final-page budget, push an empty closing page
        if not remaining and used > MAX_UNITS_FINAL_PAGE:
            chunks.append([])

    pages: list[dict[str, Any]] = []
    running = 0.0
    total_pages = len(chunks)
    for idx, chunk in enumerate(chunks, start=1):
        brought = running
        page_sum = sum(float(r["line_total"]) for r in chunk)
        running = brought + page_sum
        pages.append(
            {
                "page_number": idx,
                "total_pages": total_pages,
                "is_final_page": idx == total_pages,
                "rows": chunk,
                "brought_forward": brought,
                "page_subtotal": page_sum,
                "cumulative_subtotal": running,
            }
        )
    return pages


def _build_pdf_rows(quote: Any) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for b in quote.blinds:
        has_dims = Decimal(b.width_cm) > 0 and Decimal(b.height_cm) > 0
        room_part = f" ({b.room_label})" if b.room_label else ""
        if has_dims:
            width_m = float(Decimal(b.width_cm) / Decimal("100"))
            height_m = float(Decimal(b.height_cm) / Decimal("100"))
            lienzo_word = "LIENZO" if b.applied_lienzos == 1 else "LIENZOS"
            desc = f"{b.fabric_name_snapshot}  {b.applied_lienzos} {lienzo_word}  {width_m:.2f}m X {height_m:.2f}m{room_part}"
        else:
            desc = f"{b.fabric_name_snapshot}{room_part}"
        rows.append(
            {
                "code": b.product_code_snapshot or b.internal_code_snapshot,
                "description_full": desc,
                "quantity_display": str(b.quantity),
                "unit_price": float(b.unit_net_price),
                "line_total": float(b.line_total_net),
                "price_per_m2": float(b.price_per_m2) if has_dims else None,
                "is_courtesy": bool(b.is_courtesy),
            }
        )
    for s in quote.service_items:
        qty_f = float(s.quantity)
        rows.append(
            {
                "code": s.code_snapshot,
                "description_full": s.description,
                "quantity_display": f"{qty_f:g}",
                "unit_price": float(s.unit_price),
                "line_total": float(s.line_total),
                "price_per_m2": None,
                "is_courtesy": bool(s.is_courtesy),
            }
        )
    return rows


def render_quote_html(
    quote: Any,
    profile: dict[str, Any],
    installments: list[dict[str, Any]],
) -> str:
    """Render the official WeasyPrint HTML document for a quote."""
    pages = paginate_quote_rows(_build_pdf_rows(quote))
    client_header_text = _build_client_header_text(
        getattr(quote, "client_name_snapshot", None),
        getattr(quote, "client_address_snapshot", None),
    )
    observation_lines = _resolve_observation_lines(
        getattr(quote, "observations", None),
        profile.get("default_observations"),
    )
    return _jinja_env.get_template("quote.html").render(
        quote=quote,
        folio_display=quote.folio_display,
        spanish_date=format_spanish_date(quote.created_at),
        tax_rate_pct=_format_tax_rate_pct(quote.tax_rate),
        client_header_text=client_header_text,
        observation_lines=observation_lines,
        profile=profile,
        pages=pages,
        installments=installments,
        logo_data_uri=_load_asset_data_uri("tonopersianasLogo.jpg", "image/jpeg"),
        banner_data_uri=_load_asset_data_uri("banner_citibanamex_3msi.png", "image/png"),
    )


def generate_and_archive_server_pdf(
    db: Session,
    quote_id: uuid.UUID,
    confirm_manual_overrides: bool,
    user: UserProfile,
    storage: PdfStorageProvider | None = None,
) -> tuple[bytes, QuotePdf]:
    """Generate authoritative WeasyPrint PDF, enforce permissions & Rule 13 override gate, and archive privately."""
    quote = get_quote_full(db, quote_id)
    assert_can_manage_quote(quote, user, "generar el PDF de")
    if quote.has_manual_overrides and not confirm_manual_overrides:
        raise AppError(
            code="MANUAL_OVERRIDE_CONFIRMATION_REQUIRED",
            message=(
                "Esta cotización tiene modificaciones manuales. "
                "Confirma la advertencia antes de generar o descargar el PDF."
            ),
            status_code=409,
        )

    if quote.status != QuoteStatus.VENDIDA and (not quote.is_folio_finalized or quote.yearly_seq is None):
        assign_yearly_sequence_if_missing(db, quote, user)

    settings = ensure_default_settings(db)
    snapshot = quote.calculation_snapshot or {}
    profile = snapshot.get("business_profile_snapshot") or {
        "brand_name": settings.brand_name,
        "slogan": settings.slogan,
        "values_line": settings.values_line,
        "commercial_terms": settings.commercial_terms,
        "payment_methods": settings.payment_methods,
        "contact_info": settings.contact_info,
        "default_observations": settings.default_observations,
        "promo_banner_config": settings.promo_banner_config,
    }
    installments = snapshot.get("installments", [])
    html = render_quote_html(quote=quote, profile=profile, installments=installments)
    pdf_bytes = weasyprint.HTML(string=html).write_pdf()

    provider = storage or get_pdf_storage()
    rel_key = f"{quote.folio_year}/{quote.folio_display}.pdf"
    storage_path, sha256_hex, size_bytes = provider.save_pdf(rel_key, pdf_bytes)

    pdf_record = QuotePdf(
        quote_id=quote.id,
        folio_display_snapshot=quote.folio_display,
        storage_provider=provider.provider_name,
        storage_path=storage_path,
        source_type=PdfSourceType.SERVER_WEASYPRINT,
        file_size_bytes=size_bytes,
        sha256_hash=sha256_hex,
        override_confirmed_at=utcnow() if quote.has_manual_overrides else None,
        created_by=user.id,
    )
    db.add(pdf_record)
    db.commit()
    db.refresh(pdf_record)
    return pdf_bytes, pdf_record


def store_offline_fallback_pdf(
    db: Session,
    quote_id: uuid.UUID,
    pdf_bytes: bytes,
    confirm_manual_overrides: bool,
    user: UserProfile,
    storage: PdfStorageProvider | None = None,
) -> QuotePdf:
    """Archive a delayed offline PWA fallback PDF into private local storage and assign yearly_seq."""
    quote = get_quote_full(db, quote_id)
    assert_can_manage_quote(quote, user, "archivar el PDF de")
    if not pdf_bytes or not pdf_bytes.startswith(b"%PDF"):
        raise AppError("INVALID_PDF", "El archivo subido no es un PDF válido.", status_code=400)
    if quote.has_manual_overrides and not confirm_manual_overrides:
        raise AppError(
            code="MANUAL_OVERRIDE_CONFIRMATION_REQUIRED",
            message="Debes confirmar las modificaciones manuales antes de archivar el PDF.",
            status_code=409,
        )

    if quote.status != QuoteStatus.VENDIDA and (not quote.is_folio_finalized or quote.yearly_seq is None):
        assign_yearly_sequence_if_missing(db, quote, user)

    provider = storage or get_pdf_storage()
    rel_key = f"{quote.folio_year}/{quote.folio_display}-offline.pdf"
    storage_path, sha256_hex, size_bytes = provider.save_pdf(rel_key, pdf_bytes)

    pdf_record = QuotePdf(
        quote_id=quote.id,
        folio_display_snapshot=quote.folio_display,
        storage_provider=provider.provider_name,
        storage_path=storage_path,
        source_type=PdfSourceType.PWA_FALLBACK,
        file_size_bytes=size_bytes,
        sha256_hash=sha256_hex,
        override_confirmed_at=utcnow() if quote.has_manual_overrides else None,
        created_by=user.id,
    )
    db.add(pdf_record)
    db.commit()
    db.refresh(pdf_record)
    return pdf_record


def read_latest_archived_pdf(
    db: Session, quote_id: uuid.UUID, storage: PdfStorageProvider | None = None
) -> tuple[bytes, QuotePdf]:
    pdf_record = db.scalar(
        select(QuotePdf).where(QuotePdf.quote_id == quote_id).order_by(QuotePdf.created_at.desc())
    )
    if pdf_record is None:
        raise AppError("PDF_NOT_FOUND", "Aún no existe un PDF archivado para esta cotización.", status_code=404)
    provider = storage or get_pdf_storage()
    return provider.read_pdf(pdf_record.storage_path), pdf_record
