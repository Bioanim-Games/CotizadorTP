"""Analyze historical free-form REP repairs to surface recurring insumo patterns for new templates."""

from decimal import Decimal, ROUND_HALF_UP
from typing import Any
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from api.models.enums import QuoteStatus
from api.models.quoter import Quote, QuoteBlind, QuoteBomItem
from api.schemas.quoter import (
    RepairPatternGroupOut,
    RepairPatternInsumoOut,
    RepairPatternsResponseOut,
    RepairTopInsumoOut,
)


def _item_signature(bi: QuoteBomItem) -> str:
    if bi.material_id is not None and not bi.is_custom_item:
        return f"MAT:{bi.material_id}"
    return f"CUSTOM:{(bi.material_name_snapshot or '').strip().upper()}"


def _suggest_family_and_prefix(include_fabric: bool, has_insumos: bool) -> tuple[str, str]:
    if not include_fabric and has_insumos:
        return "REPI*", "TMP-REPI-"
    if include_fabric and has_insumos:
        return "REPT*I*", "TMP-REPTI-"
    if include_fabric and not has_insumos:
        return "REPT*", "TMP-REPT-"
    return "REP", "TMP-REP-"


def analyze_rep_repair_patterns(db: Session) -> RepairPatternsResponseOut:
    """Group all free-form REP repairs (is_service_item=True, product_id IS NULL) on non-cancelled quotes."""
    rep_blinds = list(
        db.scalars(
            select(QuoteBlind)
            .join(Quote, Quote.id == QuoteBlind.quote_id)
            .where(
                Quote.status != QuoteStatus.CANCELADA,
                QuoteBlind.is_service_item.is_(True),
                QuoteBlind.product_id.is_(None),
            )
            .order_by(Quote.created_at.desc())
        ).all()
    )

    total_rep = len(rep_blinds)
    if total_rep == 0:
        return RepairPatternsResponseOut(
            total_rep_repairs=0,
            unique_patterns_count=0,
            patterns=[],
            top_insumos=[],
        )

    blind_ids = [b.id for b in rep_blinds]
    bom_rows = list(
        db.scalars(select(QuoteBomItem).where(QuoteBomItem.quote_blind_id.in_(blind_ids))).all()
    )
    bom_by_blind: dict[uuid.UUID, list[QuoteBomItem]] = {}
    for bi in bom_rows:
        bom_by_blind.setdefault(bi.quote_blind_id, []).append(bi)

    groups: dict[str, dict[str, Any]] = {}
    insumo_freq: dict[str, dict[str, Any]] = {}

    for b in rep_blinds:
        items = bom_by_blind.get(b.id, [])
        unique_items: dict[str, QuoteBomItem] = {}
        for bi in items:
            sig = _item_signature(bi)
            if sig not in unique_items:
                unique_items[sig] = bi
            entry = insumo_freq.setdefault(
                sig,
                {
                    "material_id": None if bi.is_custom_item else bi.material_id,
                    "internal_code": bi.internal_code_snapshot,
                    "name": bi.material_name_snapshot,
                    "is_custom_item": bool(bi.is_custom_item),
                    "blind_ids": set(),
                },
            )
            entry["blind_ids"].add(b.id)

        sorted_sigs = sorted(unique_items.keys())
        fab_token = "FAB" if b.include_fabric else "NOFAB"
        pkey = f"{fab_token}|{'|'.join(sorted_sigs)}"

        grp = groups.setdefault(
            pkey,
            {
                "include_fabric": bool(b.include_fabric),
                "occurrences": 0,
                "descriptions": [],
                "insumo_acc": {},
            },
        )
        grp["occurrences"] += 1
        desc = (b.custom_description or b.fabric_name_snapshot or "").strip()
        if desc and desc not in grp["descriptions"] and len(grp["descriptions"]) < 5:
            grp["descriptions"].append(desc)

        for sig in sorted_sigs:
            bi = unique_items[sig]
            acc = grp["insumo_acc"].setdefault(
                sig,
                {
                    "material_id": None if bi.is_custom_item else bi.material_id,
                    "internal_code": bi.internal_code_snapshot,
                    "name": bi.material_name_snapshot,
                    "unit_of_measure": bi.unit_of_measure,
                    "is_custom_item": bool(bi.is_custom_item),
                    "qty_sum": Decimal("0"),
                    "count": 0,
                },
            )
            acc["qty_sum"] += Decimal(bi.quantity)
            acc["count"] += 1

    patterns_out: list[RepairPatternGroupOut] = []
    for pkey, grp in groups.items():
        insumos_out = [
            RepairPatternInsumoOut(
                material_id=acc["material_id"],
                internal_code=acc["internal_code"],
                name=acc["name"],
                unit_of_measure=acc["unit_of_measure"],
                avg_quantity=(acc["qty_sum"] / Decimal(acc["count"])).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                ),
                is_custom_item=acc["is_custom_item"],
            )
            for acc in sorted(grp["insumo_acc"].values(), key=lambda x: x["name"].lower())
        ]
        fam, prefix = _suggest_family_and_prefix(grp["include_fabric"], len(insumos_out) > 0)
        patterns_out.append(
            RepairPatternGroupOut(
                pattern_key=pkey,
                occurrences=grp["occurrences"],
                share_pct=round((grp["occurrences"] / total_rep) * 100.0, 1),
                include_fabric=grp["include_fabric"],
                suggested_code_family=fam,
                suggested_template_prefix=prefix,
                sample_descriptions=grp["descriptions"],
                insumos=insumos_out,
            )
        )

    patterns_out.sort(key=lambda p: (-p.occurrences, -len(p.insumos), p.pattern_key))

    top_out = [
        RepairTopInsumoOut(
            material_id=val["material_id"],
            internal_code=val["internal_code"],
            name=val["name"],
            occurrences=len(val["blind_ids"]),
            share_pct=round((len(val["blind_ids"]) / total_rep) * 100.0, 1),
            is_custom_item=val["is_custom_item"],
        )
        for val in insumo_freq.values()
    ]
    top_out.sort(key=lambda t: (-t.occurrences, t.name.lower()))

    return RepairPatternsResponseOut(
        total_rep_repairs=total_rep,
        unique_patterns_count=len(patterns_out),
        patterns=patterns_out,
        top_insumos=top_out[:12],
    )
