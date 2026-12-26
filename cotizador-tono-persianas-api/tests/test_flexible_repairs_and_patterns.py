"""Tests for flexible REP repairs (no template required, free description, free catalog fabric, optional dims & REP patterns)."""

from datetime import datetime, timezone
from decimal import Decimal
import uuid

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from api.services.pdf_service import render_quote_html
from api.services.quote_lifecycle_service import get_quote_full

OWNER_HDR = {"Authorization": "Bearer dev-owner"}


def _seed_repair_catalog(client: TestClient) -> dict:
    cats = client.get("/api/v1/catalog/categories", headers=OWNER_HDR).json()
    cat_id = cats[0]["id"]
    now_iso = datetime.now(timezone.utc).isoformat()

    prod = client.post(
        "/api/v1/catalog/products",
        headers=OWNER_HDR,
        json={
            "product_code": "ROLT80",
            "name": "ROLLER BLACKOUT",
            "product_type": "ROLLER",
            "catalog_kind": "PRODUCT",
            "fabric_category_id": cat_id,
        },
    ).json()

    hw1 = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "CLU-FLEX-MAX",
            "name": "CLUTCH ESTANDAR",
            "material_type": "HARDWARE",
            "pack_unit_of_measure": "pza",
            "pack_yield": 1,
            "base_unit_of_measure": "pza",
        },
    ).json()
    hw2 = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "CAD-FLEX-MAX",
            "name": "CADENA PLASTICA",
            "material_type": "HARDWARE",
            "pack_unit_of_measure": "m",
            "pack_yield": 1,
            "base_unit_of_measure": "m",
        },
    ).json()
    fab = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "TL-RL-LON-IVO-200",
            "name": "LONG BEACH IVORY",
            "material_type": "FABRIC",
            "fabric_category_id": cat_id,
            "product_id": prod["id"],
            "roll_width_cm": 200,
            "model": "LONG BEACH",
            "color_variant": "IVORY",
            "base_unit_of_measure": "m",
            "roll_widths_cm": [200],
        },
    ).json()
    for mid, price in [(hw1["id"], 60.0), (hw2["id"], 25.0), (fab["id"], 140.0)]:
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
            "code": "TMP-REP-FLEX",
            "name": "Reparación Roller Estándar",
            "catalog_kind": "SERVICE",
            "fabric_category_id": cat_id,
            "is_master": False,
            "items": [{"material_id": hw1["id"], "calc_rule": "PER_BLIND", "quantity_factor": 1}],
        },
    ).json()

    rept = client.post(
        "/api/v1/catalog/products",
        headers=OWNER_HDR,
        json={
            "product_code": "REPT80",
            "name": "REPARACION ROLLER BASE",
            "product_type": "REPARACION ROLLER",
            "catalog_kind": "SERVICE",
            "fabric_category_id": cat_id,
            "default_bom_template_id": rep_tpl["id"],
        },
    ).json()

    return {"prod": prod, "hw1": hw1, "hw2": hw2, "fab": fab, "rep_tpl": rep_tpl, "rept": rept}


def test_rep_free_form_no_template_no_dims_and_pdf(client: TestClient, db_session: Session) -> None:
    seed = _seed_repair_catalog(client)
    payload = {
        "client_name_snapshot": "CLIENTA REPARACION LIBRE",
        "blinds": [
            {
                "is_service_item": True,
                "product_id": None,
                "custom_description": "CAMBIO DE CLUTCH Y CADENA EN SALA",
                "include_fabric": False,
                "width_cm": "0",
                "height_cm": "0",
                "bom_template_id": None,
                "bom_items_override": [
                    {
                        "material_id": seed["hw1"]["id"],
                        "quantity": "1",
                        "manual_unit_price": "120.00",
                        "is_manual_edit": True,
                    }
                ],
                "quantity": 1,
            }
        ],
        "service_items": [],
    }
    res = client.post("/api/v1/quotes", json=payload, headers=OWNER_HDR)
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["total_blinds_count"] == 0
    b = data["blinds"][0]
    assert b["is_service_item"] is True
    assert b["product_id"] is None
    assert b["product_code_snapshot"] == "REP"
    assert b["custom_description"] == "CAMBIO DE CLUTCH Y CADENA EN SALA"
    assert b["fabric_name_snapshot"] == "CAMBIO DE CLUTCH Y CADENA EN SALA"
    assert b["bom_template_id"] is None
    assert Decimal(b["hardware_cost"]) == Decimal("120.00")

    # PDF must omit 0.00m X 0.00m and $/m2 when dimensions are 0
    q_orm = get_quote_full(db_session, uuid.UUID(data["id"]))
    html = render_quote_html(q_orm, q_orm.calculation_snapshot["business_profile_snapshot"], [])
    assert "REP" in html
    assert "CAMBIO DE CLUTCH Y CADENA EN SALA" in html
    assert "0.00m X 0.00m" not in html


def test_rep_free_fabric_from_product_catalog_keeps_rep_code_and_rp_folio(client: TestClient) -> None:
    seed = _seed_repair_catalog(client)
    fab = seed["fab"]
    payload = {
        "client_name_snapshot": "PEDRO REPARACION TELA LIBRE",
        "blinds": [
            {
                "is_service_item": True,
                "product_id": None,
                "custom_description": "CAMBIO DE TELA EN PERSIANA EXISTENTE",
                "include_fabric": True,
                "model": fab["model"],
                "color_variant": fab["color_variant"],
                "width_cm": "150",
                "height_cm": "180",
                "bom_template_id": None,
                "quantity": 1,
            }
        ],
        "service_items": [],
    }
    res = client.post("/api/v1/quotes", json=payload, headers=OWNER_HDR)
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["total_blinds_count"] == 0
    b = data["blinds"][0]
    assert b["is_service_item"] is True
    assert b["product_id"] is None
    assert b["product_code_snapshot"] == "REP"
    assert not b["product_code_snapshot"].startswith("TL-")
    assert b["material_id"] == fab["id"]
    assert b["bom_template_id"] is None
    assert len(data["bom_items"]) == 0

    fin = client.post(f"/api/v1/quotes/{data['id']}/finalize", headers=OWNER_HDR)
    assert fin.status_code == 200, fin.text
    assert "-1RP-" in fin.json()["folio_display"]

    cloned = client.post(f"/api/v1/quotes/{data['id']}/clone", headers=OWNER_HDR)
    assert cloned.status_code == 201, cloned.text
    cb = cloned.json()["blinds"][0]
    assert cb["is_service_item"] is True
    assert cb["custom_description"] == "CAMBIO DE TELA EN PERSIANA EXISTENTE"
    assert cb["product_code_snapshot"] == "REP"


def test_rept_template_allows_any_catalog_fabric_and_explicit_null_bom_template(client: TestClient) -> None:
    seed = _seed_repair_catalog(client)
    payload = {
        "client_name_snapshot": "LUISA REPT TELA PERSONALIZADA",
        "blinds": [
            {
                "is_service_item": True,
                "product_id": seed["rept"]["id"],
                "include_fabric": True,
                "model": seed["fab"]["model"],
                "color_variant": seed["fab"]["color_variant"],
                "width_cm": "140",
                "height_cm": "160",
                "bom_template_id": None,
                "quantity": 1,
            }
        ],
        "service_items": [],
    }
    res = client.post("/api/v1/quotes", json=payload, headers=OWNER_HDR)
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["total_blinds_count"] == 0
    b = data["blinds"][0]
    assert b["product_code_snapshot"] == "REPT80"
    assert b["material_id"] == seed["fab"]["id"]
    assert b["bom_template_id"] is None
    assert len(data["bom_items"]) == 0


def test_rep_repair_patterns_groups_shared_insumos(client: TestClient) -> None:
    seed = _seed_repair_catalog(client)
    for i, desc in enumerate(["CAMBIO CLUTCH Y CADENA #1", "CAMBIO CLUTCH Y CADENA #2"]):
        res = client.post(
            "/api/v1/quotes",
            json={
                "client_name_snapshot": f"CLIENTE PATRON {i}",
                "blinds": [
                    {
                        "is_service_item": True,
                        "product_id": None,
                        "custom_description": desc,
                        "include_fabric": False,
                        "width_cm": "0",
                        "height_cm": "0",
                        "bom_template_id": None,
                        "bom_items_override": [
                            {"material_id": seed["hw1"]["id"], "quantity": "1", "is_manual_edit": True},
                            {"material_id": seed["hw2"]["id"], "quantity": "2", "is_manual_edit": True},
                        ],
                        "quantity": 1,
                    }
                ],
                "service_items": [],
            },
            headers=OWNER_HDR,
        )
        assert res.status_code == 201, res.text

    pat = client.get("/api/v1/bom-templates/repair-patterns", headers=OWNER_HDR)
    assert pat.status_code == 200, pat.text
    body = pat.json()
    assert body["total_rep_repairs"] == 2
    assert body["unique_patterns_count"] == 1
    grp = body["patterns"][0]
    assert grp["occurrences"] == 2
    assert grp["suggested_code_family"] == "REPI*"
    assert grp["suggested_template_prefix"] == "TMP-REPI-"
    assert len(grp["insumos"]) == 2
    assert len(body["top_insumos"]) == 2
