"""Size-aware two-layer pricing: strict per-item 6-month MAX + latest fallback + sibling-size suggestion."""

import calendar
from datetime import datetime, timezone
from decimal import Decimal
import hashlib
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from api.models.catalog import Material, PurchaseRecord
from api.schemas.catalog import EffectivePriceOut, SiblingSizePriceRef
from api.services.seed_service import ensure_default_settings

STALE_WARNING_TEXT = ">6 meses sin compra"
NO_HISTORY_WARNING_TEXT = "Sin historial de compras — registra una compra o ingresa un ajuste manual"


def subtract_months(dt: datetime, months: int) -> datetime:
    utc_dt = dt.astimezone(timezone.utc) if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    total_months = utc_dt.year * 12 + (utc_dt.month - 1) - months
    year, month_zero = divmod(total_months, 12)
    month = month_zero + 1
    last_day = calendar.monthrange(year, month)[1]
    return utc_dt.replace(year=year, month=month, day=min(utc_dt.day, last_day))


def normalize_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def compute_purchase_fingerprint(
    material_id: uuid.UUID,
    purchased_at: datetime,
    unit_price_sin_iva: Decimal,
    quantity: Decimal,
    supplier_name: str,
    invoice_ref: str | None = None,
) -> str:
    raw = "|".join(
        [
            str(material_id),
            normalize_utc(purchased_at).strftime("%Y-%m-%dT%H:%M:%SZ"),
            f"{Decimal(unit_price_sin_iva):.4f}",
            f"{Decimal(quantity):.3f}",
            supplier_name.strip().lower(),
            (invoice_ref or "").strip().lower(),
        ]
    )
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _primary_roll_width_cm(mat: Material) -> Decimal | None:
    if mat.roll_width_cm is not None:
        return Decimal(mat.roll_width_cm)
    widths = [Decimal(rw.roll_width_cm) for rw in (mat.roll_widths or []) if rw.is_active]
    return widths[0] if widths else None


def _pick_best_sibling(
    mat: Material,
    all_materials: list[Material],
    recent_by_mat: dict[uuid.UUID, tuple[Decimal, Decimal, int, datetime]],
) -> Material | None:
    """Find best recent sibling SKU in another roll width (Priority: same product+model+color -> product+model -> product/code)."""
    recent_others = [s for s in all_materials if s.id != mat.id and s.id in recent_by_mat]
    if not recent_others:
        return None
    m_mod = (mat.model or "").strip().upper()
    m_col = (mat.color_variant or "").strip().upper()
    tiers: list[list[Material]] = []
    if mat.product_id is not None:
        tiers.append(
            [
                s for s in recent_others
                if s.product_id == mat.product_id
                and (s.model or "").strip().upper() == m_mod
                and (s.color_variant or "").strip().upper() == m_col
            ]
        )
        tiers.append(
            [
                s for s in recent_others
                if s.product_id == mat.product_id and (s.model or "").strip().upper() == m_mod
            ]
        )
        tiers.append([s for s in recent_others if s.product_id == mat.product_id])
    tiers.append([s for s in recent_others if s.internal_code.upper() == mat.internal_code.upper()])

    for group in tiers:
        if group:
            return max(group, key=lambda s: recent_by_mat[s.id][1])
    return None


def get_effective_prices_map(
    db: Session,
    material_ids: list[uuid.UUID] | None = None,
    as_of: datetime | None = None,
) -> dict[uuid.UUID, EffectivePriceOut]:
    """
    Strict per-item/size 6-month MAX pricing:
    - Within last 6 months: pick MAX(price), ignore older >6m rows.
    - No purchases in last 6 months: red warning + latest available recorded price for that exact item
      + non-intrusive sibling-size suggestion if another roll width of the same code/family was bought in <6m.
    """
    settings = ensure_default_settings(db)
    now_dt = normalize_utc(as_of or datetime.now(timezone.utc))
    cutoff = subtract_months(now_dt, settings.price_lookback_months)

    all_materials = list(
        db.scalars(select(Material).options(selectinload(Material.roll_widths))).all()
    )
    if not all_materials:
        return {}

    target_set = set(material_ids) if material_ids is not None else {m.id for m in all_materials}
    if not target_set:
        return {}

    all_purchases = list(db.scalars(select(PurchaseRecord)).all())
    by_mat: dict[uuid.UUID, list[PurchaseRecord]] = {m.id: [] for m in all_materials}
    for pr in all_purchases:
        if pr.material_id in by_mat:
            by_mat[pr.material_id].append(pr)

    # First pass: compute recent 6m max per material to enable sibling-size suggestions
    recent_by_mat: dict[uuid.UUID, tuple[Decimal, Decimal, int, datetime]] = {}
    for mat in all_materials:
        rows = by_mat[mat.id]
        recent = [r for r in rows if normalize_utc(r.purchased_at) >= cutoff]
        if recent:
            max_unit = max(Decimal(r.unit_price_sin_iva) for r in recent)
            max_base = max(Decimal(r.base_unit_price) for r in recent)
            last_dt = max(normalize_utc(r.purchased_at) for r in recent)
            recent_by_mat[mat.id] = (max_unit, max_base, len(recent), last_dt)

    # Index recent materials by internal_code for fast sibling lookup
    recent_siblings_by_code: dict[str, list[Material]] = {}
    for mat in all_materials:
        if mat.id in recent_by_mat:
            recent_siblings_by_code.setdefault(mat.internal_code.upper(), []).append(mat)

    result: dict[uuid.UUID, EffectivePriceOut] = {}
    for mat in all_materials:
        if mat.id not in target_set:
            continue
        rows = by_mat[mat.id]
        if mat.id in recent_by_mat:
            max_unit, max_base, count_6m, last_dt = recent_by_mat[mat.id]
            result[mat.id] = EffectivePriceOut(
                material_id=mat.id,
                internal_code=mat.internal_code,
                effective_unit_price=max_unit,
                effective_base_unit_price=max_base,
                purchases_6m_count=count_6m,
                last_purchased_at=last_dt,
                stale_price_warning=False,
                warning_message=None,
                price_source="LAST_6_MONTHS_MAX",
                sibling_size_suggestion=None,
            )
            continue

        # No purchases in last 6 months -> find sibling-size recent suggestion (never overwrites!)
        sibling_ref: SiblingSizePriceRef | None = None
        best_sib = _pick_best_sibling(mat, all_materials, recent_by_mat)
        if best_sib is not None:
            _, sib_base, _, sib_dt = recent_by_mat[best_sib.id]
            sib_rw = _primary_roll_width_cm(best_sib)
            size_txt = f"rollo {float(sib_rw) / 100:.2f} m" if sib_rw else best_sib.name
            sibling_ref = SiblingSizePriceRef(
                material_id=best_sib.id,
                internal_code=best_sib.internal_code,
                material_name=best_sib.name,
                roll_width_cm=sib_rw,
                recent_max_base_unit_price=sib_base,
                last_purchased_at=sib_dt,
                suggestion_message=(
                    f"Referencia: Otra medida ({size_txt} · {best_sib.internal_code}) "
                    f"tuvo compra en los últimos 6 meses a ${sib_base:.2f}/{best_sib.base_unit_of_measure}."
                ),
            )

        if rows:
            # Suggest/use the latest available recorded purchase for this exact item
            latest_row = max(rows, key=lambda r: (normalize_utc(r.purchased_at), Decimal(r.base_unit_price)))
            result[mat.id] = EffectivePriceOut(
                material_id=mat.id,
                internal_code=mat.internal_code,
                effective_unit_price=Decimal(latest_row.unit_price_sin_iva),
                effective_base_unit_price=Decimal(latest_row.base_unit_price),
                purchases_6m_count=0,
                last_purchased_at=normalize_utc(latest_row.purchased_at),
                stale_price_warning=True,
                warning_message=STALE_WARNING_TEXT,
                price_source="HISTORICAL_FALLBACK",
                sibling_size_suggestion=sibling_ref,
            )
        else:
            result[mat.id] = EffectivePriceOut(
                material_id=mat.id,
                internal_code=mat.internal_code,
                effective_unit_price=Decimal("0"),
                effective_base_unit_price=Decimal("0"),
                purchases_6m_count=0,
                last_purchased_at=None,
                stale_price_warning=True,
                warning_message=NO_HISTORY_WARNING_TEXT,
                price_source="NO_HISTORY",
                sibling_size_suggestion=sibling_ref,
            )

    return result
