"""Helper to hydrate quote child ORM rows (blinds, BOM items, service items, override logs)."""

from decimal import Decimal
from typing import Any
import uuid

from sqlalchemy.orm import Session

from api.models.core import UserProfile
from api.models.enums import OverrideTargetType
from api.models.quoter import Quote, QuoteBlind, QuoteBomItem, QuoteOverrideLog, QuoteServiceItem


def hydrate_quote_children(db: Session, quote: Quote, calc: dict[str, Any], user: UserProfile) -> None:
    quote.blinds.clear()
    quote.bom_items.clear()
    quote.service_items.clear()
    quote.override_logs.clear()
    db.flush()

    for b in calc["blinds"]:
        blind = QuoteBlind(
            quote_id=quote.id,
            sort_order=b["sort_order"],
            room_label=b["room_label"],
            product_id=uuid.UUID(b["product_id"]) if b.get("product_id") else None,
            product_code_snapshot=b.get("product_code_snapshot"),
            material_id=uuid.UUID(b["material_id"]) if b.get("material_id") else None,
            manual_material_override=bool(b.get("manual_material_override", False)),
            is_service_item=bool(b.get("is_service_item", False)),
            custom_description=b.get("custom_description"),
            include_fabric=bool(b.get("include_fabric", True)),
            is_courtesy=bool(b.get("is_courtesy", False)),
            internal_code_snapshot=b["internal_code_snapshot"],
            fabric_name_snapshot=b["fabric_name_snapshot"],
            width_cm=Decimal(b["width_cm"]),
            height_cm=Decimal(b["height_cm"]),
            clearance_top_cm=Decimal(b["clearance_top_cm"]),
            clearance_bottom_cm=Decimal(b["clearance_bottom_cm"]),
            clearance_left_cm=Decimal(b["clearance_left_cm"]),
            clearance_right_cm=Decimal(b["clearance_right_cm"]),
            clearance_overrides=b["clearance_overrides"],
            tube_allowance_cm=Decimal(b["tube_allowance_cm"]),
            effective_width_cm=Decimal(b["effective_width_cm"]),
            effective_drop_cm=Decimal(b["effective_drop_cm"]),
            selected_roll_width_cm=Decimal(b["selected_roll_width_cm"]),
            is_rotated=b["is_rotated"],
            calculated_lienzos=b["calculated_lienzos"],
            applied_lienzos=b["applied_lienzos"],
            lienzo_override_reason=b["lienzo_override_reason"],
            fabric_linear_meters=Decimal(b["fabric_linear_meters"]),
            fabric_unit_price_snapshot=Decimal(b["fabric_unit_price_snapshot"]),
            stale_price_warning=b["stale_price_warning"],
            bom_template_id=uuid.UUID(b["bom_template_id"]) if b["bom_template_id"] else None,
            fabric_cost=Decimal(b["fabric_cost"]),
            hardware_cost=Decimal(b["hardware_cost"]),
            unit_net_price=Decimal(b["unit_net_price"]),
            quantity=b["quantity"],
            line_total_net=Decimal(b["line_total_net"]),
            price_per_m2=Decimal(b["price_per_m2"]),
            warnings=b["warnings"],
        )
        db.add(blind)
        db.flush()
        for bom in b["bom_items"]:
            quote.bom_items.append(
                QuoteBomItem(
                    quote_id=quote.id,
                    quote_blind_id=blind.id,
                    material_id=uuid.UUID(bom["material_id"]) if bom.get("material_id") else None,
                    is_custom_item=bool(bom.get("is_custom_item", False)),
                    internal_code_snapshot=bom["internal_code_snapshot"],
                    material_name_snapshot=bom["material_name_snapshot"],
                    quantity=Decimal(bom["quantity"]),
                    unit_of_measure=bom["unit_of_measure"],
                    unit_price_snapshot=Decimal(bom["unit_price_snapshot"]),
                    manual_unit_price=(
                        Decimal(bom["manual_unit_price"])
                        if bom.get("manual_unit_price") is not None
                        else None
                    ),
                    stale_price_warning=bom["stale_price_warning"],
                    line_cost=Decimal(bom["line_cost"]),
                    is_manual_edit=bom["is_manual_edit"],
                    override_reason=bom["override_reason"],
                )
            )

    for srv in calc["service_items"]:
        db.add(
            QuoteServiceItem(
                quote_id=quote.id,
                material_id=uuid.UUID(srv["material_id"]) if srv["material_id"] else None,
                code_snapshot=srv["code_snapshot"],
                description=srv["description"],
                quantity=Decimal(srv["quantity"]),
                unit_price=Decimal(srv["unit_price"]),
                line_total=Decimal(srv["line_total"]),
                is_courtesy=bool(srv.get("is_courtesy", False)),
                sort_order=srv["sort_order"],
            )
        )

    for ov in calc["override_logs"]:
        db.add(
            QuoteOverrideLog(
                quote_id=quote.id,
                target_type=OverrideTargetType(ov["target_type"]),
                field_name=ov["field_name"],
                calculated_value=ov["calculated_value"],
                overridden_value=ov["overridden_value"],
                reason=ov["reason"],
                overridden_by=user.id,
            )
        )
    db.flush()
    db.expire(quote)
