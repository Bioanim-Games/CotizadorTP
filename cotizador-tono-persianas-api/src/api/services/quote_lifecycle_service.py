"""Quote lifecycle, ownership permissions, draft deletion, reversible cancellation, and cloning."""

from decimal import Decimal
from typing import Any
import uuid

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session, selectinload

from api.core.errors import AppError
from api.models.catalog import Material
from api.models.core import UserProfile, utcnow
from api.models.enums import QuoteStatus
from api.models.quoter import Quote, QuoteBomItem, QuotePdf, QuoteYearCounter
from api.schemas.quoter import (
    ClearanceOverrideIn,
    QuoteBlindIn,
    QuoteBomOverrideIn,
    QuoteServiceItemIn,
    QuoteUpsertIn,
    QuoteYearlyStatsOut,
)
from api.services.folio_service import build_draft_placeholder_folio, build_meaningful_folio_base
from api.services.quote_calculator import calculate_quote_preview
from api.services.quote_hydrator import hydrate_quote_children
from api.services.quote_permissions import assert_can_manage_quote, assert_can_reassign_quote

ALLOWED_TRANSITIONS: dict[QuoteStatus, set[QuoteStatus]] = {
    QuoteStatus.BORRADOR: {QuoteStatus.ENVIADA, QuoteStatus.CANCELADA},
    QuoteStatus.ENVIADA: {QuoteStatus.VENDIDA, QuoteStatus.CANCELADA, QuoteStatus.BORRADOR},
    QuoteStatus.VENDIDA: set(),  # Strictly immutable / Read-Only!
    QuoteStatus.CANCELADA: {QuoteStatus.BORRADOR, QuoteStatus.ENVIADA},
}


def assign_yearly_sequence_if_missing(db: Session, quote: Quote, user: UserProfile | None = None) -> str:
    """Finalize deferred meaningful Folio and atomically assign yearly_seq ONLY when saved in DB."""
    if quote.is_folio_finalized and quote.yearly_seq is not None:
        return quote.folio_display

    if not quote.is_folio_finalized:
        mat_ids = [b.material_id for b in quote.blinds if b.material_id is not None and not b.is_service_item]
        mats = list(db.scalars(select(Material).where(Material.id.in_(mat_ids))).all()) if mat_ids else []
        actor = user or db.get(UserProfile, quote.owner_user_id) or db.get(UserProfile, quote.created_by)
        assert actor is not None
        base, year = build_meaningful_folio_base(
            client_name=quote.client_name_snapshot,
            client_phone=quote.client_phone_snapshot,
            materials=mats,
            total_blinds=quote.total_blinds_count or sum(b.quantity for b in quote.blinds),
            services_count=len(quote.service_items),
            user=actor,
            now=quote.created_at,
        )
        quote.folio_year = year
        candidate_base = base
        suffix_n = 2
        while (
            db.scalar(select(Quote.id).where(Quote.folio_base == candidate_base, Quote.id != quote.id))
            is not None
        ):
            candidate_base = f"{base}-{suffix_n}"
            suffix_n += 1
        quote.folio_base = candidate_base

    counter = db.get(QuoteYearCounter, quote.folio_year)
    if counter is None:
        counter = QuoteYearCounter(year=quote.folio_year, last_seq=1)
        db.add(counter)
        db.flush()
    else:
        counter.last_seq += 1
        db.flush()

    quote.yearly_seq = counter.last_seq
    quote.folio_display = f"{quote.folio_base}-{counter.last_seq:02d}"
    quote.is_folio_finalized = True
    db.flush()
    return quote.folio_display


def _apply_calc_fields(quote: Quote, payload: QuoteUpsertIn, calc: dict[str, Any], user: UserProfile) -> None:
    quote.client_id = payload.client_id
    quote.client_name_snapshot = payload.client_name_snapshot.strip()
    quote.client_address_snapshot = payload.client_address_snapshot.strip() if payload.client_address_snapshot else None
    quote.client_phone_snapshot = payload.client_phone_snapshot.strip() if payload.client_phone_snapshot else None
    quote.currency_code = calc["currency_code"]
    quote.currency_suffix = calc["currency_suffix"]
    quote.tax_enabled = calc["tax_enabled"]
    quote.tax_label = calc["tax_label"]
    quote.tax_rate = Decimal(calc["tax_rate"])
    quote.markup_multiplier = Decimal(calc["markup_multiplier"])
    quote.discount_code = payload.discount_code
    quote.discount_label = payload.discount_label
    quote.discount_type = payload.discount_type
    quote.discount_value = payload.discount_value
    quote.subtotal_amount = Decimal(calc["subtotal_amount"])
    quote.discount_amount = Decimal(calc["discount_amount"])
    quote.taxable_base = Decimal(calc["taxable_base"])
    quote.tax_amount = Decimal(calc["tax_amount"])
    quote.total_amount = Decimal(calc["total_amount"])
    quote.total_blinds_count = calc["total_blinds_count"]
    quote.has_manual_overrides = calc["has_manual_overrides"]
    quote.has_stale_prices = calc["has_stale_prices"]
    quote.observations = payload.observations
    quote.calculation_snapshot = calc
    quote.updated_by = user.id


def create_quote(
    db: Session, payload: QuoteUpsertIn, user: UserProfile, cloned_from: uuid.UUID | None = None
) -> Quote:
    calc = calculate_quote_preview(db, payload)
    placeholder_base, year = build_draft_placeholder_folio()
    folio_base = (payload.folio_base or placeholder_base).strip().upper()
    if db.scalar(select(Quote.id).where(Quote.folio_base == folio_base)) is not None:
        folio_base, year = build_draft_placeholder_folio()

    quote = Quote(
        client_name_snapshot=payload.client_name_snapshot.strip(),
        client_address_snapshot=payload.client_address_snapshot.strip() if payload.client_address_snapshot else None,
        client_phone_snapshot=payload.client_phone_snapshot.strip() if payload.client_phone_snapshot else None,
        folio_base=folio_base,
        folio_year=year,
        yearly_seq=None,
        folio_display=folio_base,
        is_folio_finalized=False,
        status=QuoteStatus.BORRADOR,
        cloned_from_quote_id=cloned_from,
        owner_user_id=user.id,
        created_by=user.id,
        updated_by=user.id,
    )
    _apply_calc_fields(quote, payload, calc, user)
    db.add(quote)
    db.flush()
    hydrate_quote_children(db, quote, calc, user)
    db.commit()
    return get_quote_full(db, quote.id)


def get_quote_full(db: Session, quote_id: uuid.UUID) -> Quote:
    quote = db.scalar(
        select(Quote)
        .options(
            selectinload(Quote.owner),
            selectinload(Quote.blinds),
            selectinload(Quote.bom_items),
            selectinload(Quote.service_items),
            selectinload(Quote.override_logs),
            selectinload(Quote.pdfs),
        )
        .where(Quote.id == quote_id)
    )
    if quote is None:
        raise AppError("QUOTE_NOT_FOUND", "La cotización no fue encontrada.", status_code=404)
    return quote


def update_quote(db: Session, quote_id: uuid.UUID, payload: QuoteUpsertIn, user: UserProfile) -> Quote:
    quote = get_quote_full(db, quote_id)
    assert_can_manage_quote(quote, user, "editar")
    if quote.status == QuoteStatus.VENDIDA:
        raise AppError(
            code="QUOTE_READ_ONLY",
            message=f"La cotización {quote.folio_display} está en estado VENDIDA y es de solo lectura.",
            status_code=409,
        )
    if quote.status == QuoteStatus.CANCELADA:
        raise AppError(
            code="QUOTE_CANCELLED_READ_ONLY",
            message=f"La cotización {quote.folio_display} está CANCELADA. Revierte la cancelación para editarla.",
            status_code=409,
        )
    calc = calculate_quote_preview(db, payload)
    _apply_calc_fields(quote, payload, calc, user)
    hydrate_quote_children(db, quote, calc, user)
    db.commit()
    return get_quote_full(db, quote.id)


def transition_quote_status(
    db: Session, quote_id: uuid.UUID, target_status: QuoteStatus, user: UserProfile
) -> Quote:
    quote = get_quote_full(db, quote_id)
    assert_can_manage_quote(quote, user, "cambiar el estado de")
    if quote.status == QuoteStatus.VENDIDA:
        raise AppError(
            code="QUOTE_READ_ONLY",
            message=f"La cotización {quote.folio_display} está en estado VENDIDA y no puede cambiar de estado.",
            status_code=409,
        )
    if target_status not in ALLOWED_TRANSITIONS[quote.status]:
        raise AppError(
            code="INVALID_TRANSITION",
            message=f"No se permite cambiar de {quote.status.value} a {target_status.value}.",
            status_code=409,
        )

    now = utcnow()
    if quote.status == QuoteStatus.CANCELADA:
        quote.cancelled_at = None
        quote.cancelled_from_status = None
        if target_status == QuoteStatus.ENVIADA:
            assign_yearly_sequence_if_missing(db, quote, user)
            if quote.sent_at is None:
                quote.sent_at = now
    else:
        if target_status in {QuoteStatus.ENVIADA, QuoteStatus.VENDIDA}:
            assign_yearly_sequence_if_missing(db, quote, user)
        if target_status == QuoteStatus.ENVIADA:
            quote.sent_at = now
        elif target_status == QuoteStatus.VENDIDA:
            quote.sold_at = now
        elif target_status == QuoteStatus.CANCELADA:
            quote.cancelled_from_status = quote.status
            quote.cancelled_at = now

    quote.status = target_status
    quote.updated_by = user.id
    db.commit()
    return get_quote_full(db, quote.id)


def restore_cancelled_quote(db: Session, quote_id: uuid.UUID, user: UserProfile) -> Quote:
    """Revert a CANCELADA quote back to its previous state (ENVIADA or BORRADOR)."""
    quote = get_quote_full(db, quote_id)
    assert_can_manage_quote(quote, user, "reactivar")
    if quote.status != QuoteStatus.CANCELADA:
        raise AppError(
            code="QUOTE_NOT_CANCELLED",
            message="Solo se puede revertir la cancelación de una cotización en estado CANCELADA.",
            status_code=409,
        )
    target = quote.cancelled_from_status or (
        QuoteStatus.ENVIADA if quote.sent_at is not None else QuoteStatus.BORRADOR
    )
    return transition_quote_status(db, quote_id, target, user)


def delete_quote_draft(db: Session, quote_id: uuid.UUID, user: UserProfile) -> None:
    """Delete an unsent BORRADOR quote permanently; strictly blocked if ever marked ENVIADA."""
    quote = get_quote_full(db, quote_id)
    assert_can_manage_quote(quote, user, "eliminar")
    if quote.status != QuoteStatus.BORRADOR or quote.sent_at is not None:
        raise AppError(
            code="QUOTE_NOT_DELETABLE",
            message=(
                "No se puede eliminar una cotización que ya fue marcada como enviada, vendida o cancelada. "
                "Si ya no aplica, puedes cancelarla de forma reversible."
            ),
            status_code=409,
        )
    db.execute(
        update(Quote).where(Quote.cloned_from_quote_id == quote.id).values(cloned_from_quote_id=None)
    )
    db.execute(delete(QuotePdf).where(QuotePdf.quote_id == quote.id))
    db.delete(quote)
    db.commit()


def reassign_quote_owner(
    db: Session, quote_id: uuid.UUID, new_owner_id: uuid.UUID, user: UserProfile
) -> Quote:
    """Reassign quote owner; allowed even on VENDIDA strictly for owner/admin."""
    quote = get_quote_full(db, quote_id)
    assert_can_reassign_quote(quote, user)
    target_user = db.get(UserProfile, new_owner_id)
    if target_user is None or not target_user.is_active:
        raise AppError(
            code="USER_NOT_FOUND",
            message="El usuario destino no existe o está inactivo.",
            status_code=404,
        )
    quote.owner_user_id = target_user.id
    quote.updated_by = user.id
    db.commit()
    return get_quote_full(db, quote.id)


def finalize_quote_folio(db: Session, quote_id: uuid.UUID, user: UserProfile) -> Quote:
    """Explicitly finalize a completed quote's meaningful Folio and atomic yearly sequence."""
    quote = get_quote_full(db, quote_id)
    assert_can_manage_quote(quote, user, "finalizar el folio de")
    if quote.status == QuoteStatus.VENDIDA:
        return quote
    assign_yearly_sequence_if_missing(db, quote, user)
    quote.updated_by = user.id
    db.commit()
    return get_quote_full(db, quote.id)


def clone_quote(db: Session, quote_id: uuid.UUID, user: UserProfile) -> Quote:
    """Rule 11: Clone always generates a NEW unique Folio owned by the cloning user with refreshed prices."""
    source = get_quote_full(db, quote_id)
    bom_by_blind: dict[uuid.UUID, list[QuoteBomItem]] = {}
    for item in source.bom_items:
        bom_by_blind.setdefault(item.quote_blind_id, []).append(item)

    blinds_in: list[QuoteBlindIn] = []
    for b in source.blinds:
        ov_list = [
            ClearanceOverrideIn(side=o["side"], applied_cm=Decimal(o["applied_cm"]), reason=o["reason"])
            for o in (b.clearance_overrides or [])
        ]
        bom_items = bom_by_blind.get(b.id, [])
        has_custom_bom = any(
            bi.is_manual_edit or bi.is_custom_item or bi.manual_unit_price is not None
            for bi in bom_items
        )
        manual_bom = [
            QuoteBomOverrideIn(
                material_id=bi.material_id,
                custom_name=bi.material_name_snapshot if bi.is_custom_item else None,
                custom_unit=bi.unit_of_measure if bi.is_custom_item else None,
                quantity=bi.quantity,
                manual_unit_price=bi.manual_unit_price,
                override_reason=bi.override_reason,
                is_manual_edit=bi.is_manual_edit,
            )
            for bi in bom_items
        ] if has_custom_bom else None

        blinds_in.append(
            QuoteBlindIn(
                room_label=b.room_label,
                product_id=b.product_id,
                is_service_item=bool(b.is_service_item),
                custom_description=b.custom_description,
                material_id=b.material_id,
                manual_material_override=bool(b.manual_material_override),
                include_fabric=bool(b.include_fabric),
                is_courtesy=bool(b.is_courtesy),
                width_cm=b.width_cm,
                height_cm=b.height_cm,
                clearance_top_cm=b.clearance_top_cm,
                clearance_bottom_cm=b.clearance_bottom_cm,
                clearance_left_cm=b.clearance_left_cm,
                clearance_right_cm=b.clearance_right_cm,
                clearance_overrides=ov_list,
                manual_lienzos=b.applied_lienzos if b.lienzo_override_reason else None,
                lienzo_override_reason=b.lienzo_override_reason,
                bom_template_id=b.bom_template_id,
                bom_items_override=manual_bom,
                quantity=b.quantity,
            )
        )

    services_in = [
        QuoteServiceItemIn(
            material_id=s.material_id,
            code_snapshot=s.code_snapshot,
            description=s.description,
            quantity=s.quantity,
            unit_price=s.unit_price,
            is_courtesy=bool(s.is_courtesy),
        )
        for s in source.service_items
    ]

    payload = QuoteUpsertIn(
        client_id=source.client_id,
        client_name_snapshot=source.client_name_snapshot,
        client_address_snapshot=source.client_address_snapshot,
        client_phone_snapshot=source.client_phone_snapshot,
        currency_code=source.currency_code,
        currency_suffix=source.currency_suffix,
        tax_enabled=source.tax_enabled,
        tax_label=source.tax_label,
        tax_rate=source.tax_rate,
        markup_multiplier=source.markup_multiplier,
        discount_code=source.discount_code,
        discount_label=source.discount_label,
        discount_type=source.discount_type,
        discount_value=source.discount_value,
        observations=source.observations,
        blinds=blinds_in,
        service_items=services_in,
    )
    return create_quote(db, payload, user, cloned_from=source.id)


def get_yearly_quote_stats(db: Session, year: int) -> QuoteYearlyStatsOut:
    rows = db.execute(
        select(Quote.status, func.count(Quote.id))
        .where(Quote.folio_year == year)
        .group_by(Quote.status)
    ).all()
    counts = {status: int(cnt) for status, cnt in rows}
    return QuoteYearlyStatsOut(
        year=year,
        total=sum(counts.values()),
        borrador=counts.get(QuoteStatus.BORRADOR, 0),
        enviada=counts.get(QuoteStatus.ENVIADA, 0),
        vendida=counts.get(QuoteStatus.VENDIDA, 0),
        cancelada=counts.get(QuoteStatus.CANCELADA, 0),
    )
