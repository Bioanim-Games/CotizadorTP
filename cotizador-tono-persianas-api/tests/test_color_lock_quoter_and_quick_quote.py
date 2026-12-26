"""Tests for strict color lock across Modo Rápido, Cotizador Formal, and inline fabric creation."""

from datetime import datetime, timezone
from decimal import Decimal

from fastapi.testclient import TestClient

OWNER_HDR = {"Authorization": "Bearer dev-owner"}


def test_strict_color_lock_in_quick_quote_formal_quoter_and_inline_purchase(client: TestClient) -> None:
    cats = client.get("/api/v1/catalog/categories", headers=OWNER_HDR).json()
    prod = client.post(
        "/api/v1/catalog/products",
        headers=OWNER_HDR,
        json={
            "product_code": "ROLT55",
            "name": "ROLLER COLOR LOCK",
            "product_type": "ROLLER",
            "fabric_category_id": cats[0]["id"],
        },
    ).json()

    # IVORY only exists in 200 cm; BLANCO exists in 250 cm; GRIS exists in BOTH 200 cm and 250 cm
    m_ivory_200 = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "TL-RL-BLL-IVO-200",
            "name": "Blackout Long Beach Ivory 200",
            "material_type": "FABRIC",
            "fabric_category_id": cats[0]["id"],
            "product_id": prod["id"],
            "roll_width_cm": 200,
            "model": "LONG BEACH",
            "color_variant": "IVORY",
            "base_unit_of_measure": "m",
            "is_rotatable": False,
            "roll_widths_cm": [200],
        },
    ).json()
    m_blanco_250 = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "TL-RL-BLL-BLA-250",
            "name": "Blackout Long Beach Blanco 250",
            "material_type": "FABRIC",
            "fabric_category_id": cats[0]["id"],
            "product_id": prod["id"],
            "roll_width_cm": 250,
            "model": "LONG BEACH",
            "color_variant": "BLANCO",
            "base_unit_of_measure": "m",
            "is_rotatable": False,
            "roll_widths_cm": [250],
        },
    ).json()
    m_gris_200 = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "TL-RL-BLL-GRI-200",
            "name": "Blackout Long Beach Gris 200",
            "material_type": "FABRIC",
            "fabric_category_id": cats[0]["id"],
            "product_id": prod["id"],
            "roll_width_cm": 200,
            "model": "LONG BEACH",
            "color_variant": "GRIS",
            "base_unit_of_measure": "m",
            "is_rotatable": False,
            "roll_widths_cm": [200],
        },
    ).json()
    m_gris_250 = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "TL-RL-BLL-GRI-250",
            "name": "Blackout Long Beach Gris 250",
            "material_type": "FABRIC",
            "fabric_category_id": cats[0]["id"],
            "product_id": prod["id"],
            "roll_width_cm": 250,
            "model": "LONG BEACH",
            "color_variant": "GRIS",
            "base_unit_of_measure": "m",
            "is_rotatable": False,
            "roll_widths_cm": [250],
        },
    ).json()

    now_iso = datetime.now(timezone.utc).isoformat()
    for mid, price in [
        (m_ivory_200["id"], 100.0),
        (m_blanco_250["id"], 95.0),
        (m_gris_200["id"], 100.0),
        (m_gris_250["id"], 120.0),
    ]:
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

    # 1) Modo Rápido at 210x180 (eff_width=230): returns 3 separate color rows; IVORY stays on 200 cm (2 lienzos), GRIS picks 250 cm (1 lienzo)
    qq = client.post(
        "/api/v1/quick-quote/estimate",
        headers=OWNER_HDR,
        json={"approx_width_cm": 210, "approx_height_cm": 180, "product_id": prod["id"]},
    )
    assert qq.status_code == 200, qq.text
    by_color = {v["color_variant"]: v for v in qq.json()["variants"]}
    assert set(by_color.keys()) == {"BLANCO", "GRIS", "IVORY"}
    assert by_color["IVORY"]["fabric_sku"] == "TL-RL-BLL-IVO-200"
    assert by_color["IVORY"]["applied_lienzos"] == 2
    assert by_color["GRIS"]["fabric_sku"] == "TL-RL-BLL-GRI-250"
    assert by_color["GRIS"]["applied_lienzos"] == 1
    assert by_color["BLANCO"]["fabric_sku"] == "TL-RL-BLL-BLA-250"

    # 2) Modo Rápido with non-existent color -> HTTP 404 (never falls back to another color)
    qq_missing = client.post(
        "/api/v1/quick-quote/estimate",
        headers=OWNER_HDR,
        json={
            "approx_width_cm": 210,
            "approx_height_cm": 180,
            "product_id": prod["id"],
            "model": "LONG BEACH",
            "color_variant": "ROJO",
        },
    )
    assert qq_missing.status_code == 404

    # 3) Cotizador Formal: quoting IVORY at 210x180 MUST keep IVORY 200 cm (2 lienzos), NEVER jump to BLANCO 250 cm
    q_ivory = client.post(
        "/api/v1/quotes",
        headers=OWNER_HDR,
        json={
            "client_name_snapshot": "Cliente Ivory",
            "blinds": [
                {
                    "product_id": prod["id"],
                    "model": "LONG BEACH",
                    "color_variant": "IVORY",
                    "width_cm": 210,
                    "height_cm": 180,
                }
            ],
        },
    )
    assert q_ivory.status_code == 201, q_ivory.text
    b_ivo = q_ivory.json()["blinds"][0]
    assert b_ivo["internal_code_snapshot"] == "TL-RL-BLL-IVO-200"
    assert b_ivo["applied_lienzos"] == 2

    # 4) Cotizador Formal: quoting non-existent color -> 404 (no fallback)
    q_missing = client.post(
        "/api/v1/quotes",
        headers=OWNER_HDR,
        json={
            "client_name_snapshot": "Cliente Inexistente",
            "blinds": [
                {
                    "product_id": prod["id"],
                    "model": "LONG BEACH",
                    "color_variant": "AZUL MARINO",
                    "width_cm": 200,
                    "height_cm": 180,
                }
            ],
        },
    )
    assert q_missing.status_code == 404

    # 5) Cotizador Formal: manual material_id of another color when color_variant=IVORY -> 422 COLOR_MISMATCH
    q_mismatch = client.post(
        "/api/v1/quotes",
        headers=OWNER_HDR,
        json={
            "client_name_snapshot": "Cliente Mismatch",
            "blinds": [
                {
                    "product_id": prod["id"],
                    "model": "LONG BEACH",
                    "color_variant": "IVORY",
                    "material_id": m_blanco_250["id"],
                    "manual_material_override": True,
                    "width_cm": 210,
                    "height_cm": 180,
                }
            ],
        },
    )
    assert q_mismatch.status_code == 422
    assert q_mismatch.json()["error"]["code"] == "COLOR_MISMATCH"

    # 6) Inline FABRIC purchase without color -> 422 COLOR_REQUIRED; with color -> creates linked TL-* SKU
    bad_fab = client.post(
        "/api/v1/purchases",
        headers=OWNER_HDR,
        json={
            "item_kind": "MATERIAL",
            "new_material": {
                "internal_code": "TL-RL-BLL-SIN-250",
                "name": "Tela Sin Color",
                "material_type": "FABRIC",
                "product_id": prod["id"],
                "model": "LONG BEACH",
                "roll_width_cm": 250,
            },
            "supplier_name": "Maxima Distribuidora",
            "quantity": 5,
            "unit_price_sin_iva": 110.0,
            "purchased_at": now_iso,
        },
    )
    assert bad_fab.status_code == 422
    assert bad_fab.json()["error"]["code"] == "COLOR_REQUIRED"

    ok_fab = client.post(
        "/api/v1/purchases",
        headers=OWNER_HDR,
        json={
            "item_kind": "MATERIAL",
            "new_material": {
                "internal_code": "TL-RL-BLL-ARE-250",
                "name": "Blackout Long Beach Arena 250",
                "material_type": "FABRIC",
                "product_id": prod["id"],
                "model": "LONG BEACH",
                "color_variant": "ARENA",
                "pack_unit_of_measure": "m",
                "pack_yield": 1,
                "base_unit_of_measure": "m",
                "roll_width_cm": 250,
            },
            "supplier_name": "Maxima Distribuidora",
            "quantity": 10,
            "unit_price_sin_iva": 115.0,
            "purchased_at": now_iso,
        },
    )
    assert ok_fab.status_code == 201, ok_fab.text
    assert ok_fab.json()["internal_code_snapshot"] == "TL-RL-BLL-ARE-250"
    assert Decimal(ok_fab.json()["unit_price_sin_iva"]) == Decimal("115.0000")
