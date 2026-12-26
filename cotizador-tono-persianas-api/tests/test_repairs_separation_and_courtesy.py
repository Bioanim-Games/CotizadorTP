"""Tests for separating Final Products vs Repair Services, insumo-only repairs, courtesy ($0 with '-'), and PERSIANAS count."""

from datetime import datetime, timezone
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from api.services.pdf_service import render_quote_html
from api.services.quote_lifecycle_service import get_quote_full

OWNER_HDR = {"Authorization": "Bearer dev-owner"}


def test_repairs_catalog_kind_insumo_only_courtesy_and_pdf(
    client: TestClient, db_session: Session
) -> None:
    cats = client.get("/api/v1/catalog/categories", headers=OWNER_HDR).json()
    now_iso = datetime.now(timezone.utc).isoformat()

    # Create a real Final Product (PRODUCT) and a Repair Service (SERVICE)
    prod = client.post(
        "/api/v1/catalog/products",
        headers=OWNER_HDR,
        json={
            "product_code": "SENT70",
            "name": "SHEER PRODUCTO REAL",
            "product_type": "SHEER",
            "catalog_kind": "PRODUCT",
            "fabric_category_id": cats[0]["id"],
        },
    ).json()
    assert prod["catalog_kind"] == "PRODUCT"

    hw = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "CLU-REP-MAX",
            "name": "CLUTCH REPARACION",
            "material_type": "HARDWARE",
            "pack_unit_of_measure": "pza",
            "pack_yield": 1,
            "base_unit_of_measure": "pza",
        },
    ).json()
    fab = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "TL-SH-PR70-BLA-300",
            "name": "Tela Sheer 70",
            "material_type": "FABRIC",
            "fabric_category_id": cats[0]["id"],
            "product_id": prod["id"],
            "roll_width_cm": 300,
            "model": "REAL70",
            "color_variant": "BLANCO",
            "base_unit_of_measure": "m",
            "roll_widths_cm": [300],
        },
    ).json()
    for mid, price in [(hw["id"], 80.0), (fab["id"], 100.0)]:
        client.post(
            "/api/v1/purchases",
            headers=OWNER_HDR,
            json={
                "material_id": mid,
                "supplier_name": "Maxima Distribuidora",
                "quantity": 10,
                "unit_price_sin_iva": price,
                "purchased_at": now_iso,
            },
        )

    rep_tpl = client.post(
        "/api/v1/bom-templates",
        headers=OWNER_HDR,
        json={
            "code": "TMP-REP-TEST",
            "name": "Reparación Clutch Test",
            "catalog_kind": "SERVICE",
            "fabric_category_id": cats[0]["id"],
            "is_master": False,
            "items": [{"material_id": hw["id"], "calc_rule": "PER_BLIND", "quantity_factor": 1}],
        },
    ).json()
    assert rep_tpl["catalog_kind"] == "SERVICE"

    rep_srv = client.post(
        "/api/v1/catalog/products",
        headers=OWNER_HDR,
        json={
            "product_code": "REPT70",
            "name": "REPARACION CLUTCH SHEER",
            "product_type": "REPARACION SHEER",
            "catalog_kind": "SERVICE",
            "fabric_category_id": cats[0]["id"],
            "default_bom_template_id": rep_tpl["id"],
        },
    ).json()
    assert rep_srv["catalog_kind"] == "SERVICE"

    # Validation: insumo-only repair with NO fabric AND NO insumos -> HTTP 422
    bad_q = client.post(
        "/api/v1/quotes",
        headers=OWNER_HDR,
        json={
            "client_name_snapshot": "Cliente Sin Insumo",
            "blinds": [
                {
                    "product_id": rep_srv["id"],
                    "include_fabric": False,
                    "width_cm": 200,
                    "height_cm": 180,
                    "bom_items_override": [],
                }
            ],
        },
    )
    assert bad_q.status_code == 422
    assert bad_q.json()["error"]["code"] == "REPAIR_REQUIRES_FABRIC_OR_INSUMO"

    # Quote with 2 real blinds + 1 insumo-only courtesy repair + 1 courtesy fixed service (VZ)
    q = client.post(
        "/api/v1/quotes",
        headers=OWNER_HDR,
        json={
            "client_name_snapshot": "Cliente Cortesía",
            "blinds": [
                {"product_id": prod["id"], "width_cm": 200, "height_cm": 180, "quantity": 2},
                {
                    "product_id": rep_srv["id"],
                    "include_fabric": False,
                    "is_courtesy": True,
                    "courtesy_reason": "Garantía volumen",
                    "width_cm": 200,
                    "height_cm": 180,
                    "quantity": 1,
                },
            ],
            "service_items": [
                {
                    "code_snapshot": "VZ",
                    "description": "VISITA PARA INSTALACIÓN",
                    "quantity": 1,
                    "unit_price": 200.0,
                    "is_courtesy": True,
                }
            ],
        },
    )
    assert q.status_code == 201, q.text
    qdata = q.json()

    # PERSIANAS counter only counts real PRODUCT blinds (2, NOT 3)
    assert qdata["total_blinds_count"] == 2
    assert qdata["has_manual_overrides"] is True

    real_b = qdata["blinds"][0]
    rep_b = qdata["blinds"][1]
    assert rep_b["material_id"] is None
    assert rep_b["include_fabric"] is False
    assert rep_b["is_courtesy"] is True
    assert Decimal(rep_b["fabric_cost"]) == Decimal("0.00")
    assert Decimal(rep_b["hardware_cost"]) == Decimal("80.00")
    # Charged $0 to client, but reference $/m2 is preserved (> 0)!
    assert Decimal(rep_b["unit_net_price"]) == Decimal("0.00")
    assert Decimal(rep_b["line_total_net"]) == Decimal("0.00")
    assert Decimal(rep_b["price_per_m2"]) > Decimal("0.00")

    # Courtesy fixed service contributes $0 to subtotal
    srv_item = qdata["service_items"][0]
    assert srv_item["is_courtesy"] is True
    assert Decimal(srv_item["line_total"]) == Decimal("0.00")
    assert Decimal(qdata["subtotal_amount"]) == Decimal(real_b["line_total_net"])

    # Verify PDF HTML renders '-' in PRECIO and IMPORTE for courtesy rows while keeping $/m2
    import uuid as _uuid

    q_orm = get_quote_full(db_session, _uuid.UUID(qdata["id"]))
    html = render_quote_html(q_orm, q_orm.calculation_snapshot["business_profile_snapshot"], [])
    assert '<td class="right">-</td>' in html
    assert "REPT70" in html
