"""Tests for optional rotation control (allow_rotation & can_rotate) in Modo Rápido."""

from datetime import datetime, timezone
from decimal import Decimal

from fastapi.testclient import TestClient

OWNER_HDR = {"Authorization": "Bearer dev-owner"}


def test_quick_quote_optional_rotation_and_non_rotatable_fabrics(client: TestClient) -> None:
    cats = client.get("/api/v1/catalog/categories", headers=OWNER_HDR).json()
    prod = client.post(
        "/api/v1/catalog/products",
        headers=OWNER_HDR,
        json={
            "product_code": "ROLT88",
            "name": "ROLLER OPCIONAL ROTACION",
            "product_type": "ROLLER",
            "fabric_category_id": cats[0]["id"],
            "is_rotatable": True,
        },
    ).json()

    m_rot_200 = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "TL-RL-OPT-BLA-200",
            "name": "Roller Opt 200",
            "material_type": "FABRIC",
            "fabric_category_id": cats[0]["id"],
            "product_id": prod["id"],
            "roll_width_cm": 200,
            "model": "ROTABLE MIX",
            "color_variant": "BLANCO",
            "base_unit_of_measure": "m",
            "is_rotatable": True,
            "roll_widths_cm": [200],
        },
    ).json()
    m_rot_250 = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "TL-RL-OPT-BLA-250",
            "name": "Roller Opt 250",
            "material_type": "FABRIC",
            "fabric_category_id": cats[0]["id"],
            "product_id": prod["id"],
            "roll_width_cm": 250,
            "model": "ROTABLE MIX",
            "color_variant": "BLANCO",
            "base_unit_of_measure": "m",
            "is_rotatable": True,
            "roll_widths_cm": [250],
        },
    ).json()
    m_fixed_300 = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "TL-SH-NOROT-GRI-300",
            "name": "Tela No Rotable 300",
            "material_type": "FABRIC",
            "fabric_category_id": cats[0]["id"],
            "product_id": prod["id"],
            "roll_width_cm": 300,
            "model": "SIN ROTACION",
            "color_variant": "GRIS",
            "base_unit_of_measure": "m",
            "is_rotatable": False,
            "roll_widths_cm": [300],
        },
    ).json()

    now_iso = datetime.now(timezone.utc).isoformat()
    for mid, price in [(m_rot_200["id"], 90.0), (m_rot_250["id"], 110.0), (m_fixed_300["id"], 130.0)]:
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

    # 350 x 180 cm -> eff_width=370 cm, eff_drop=230 cm
    # Default allow_rotation=True: ROTABLE MIX rotates on 250 cm roll (1 lienzo, 3.70 m); SIN ROTACION stays 2 lienzos
    res_on = client.post(
        "/api/v1/quick-quote/estimate",
        headers=OWNER_HDR,
        json={"approx_width_cm": 350, "approx_height_cm": 180, "product_id": prod["id"]},
    )
    assert res_on.status_code == 200, res_on.text
    by_model_on = {v["model"]: v for v in res_on.json()["variants"]}

    rot_on = by_model_on["ROTABLE MIX"]
    assert rot_on["is_rotated"] is True
    assert rot_on["can_rotate"] is True
    assert rot_on["applied_lienzos"] == 1
    assert Decimal(rot_on["fabric_linear_meters"]) == Decimal("3.7000")

    fix_on = by_model_on["SIN ROTACION"]
    assert fix_on["is_rotated"] is False
    assert fix_on["can_rotate"] is False
    assert fix_on["applied_lienzos"] == 2
    assert Decimal(fix_on["fabric_linear_meters"]) == Decimal("4.6000")

    # allow_rotation=False: ROTABLE MIX disables rotation -> 2 lienzos, 4.60 m, STILL reports can_rotate=True
    res_off = client.post(
        "/api/v1/quick-quote/estimate",
        headers=OWNER_HDR,
        json={
            "approx_width_cm": 350,
            "approx_height_cm": 180,
            "product_id": prod["id"],
            "allow_rotation": False,
        },
    )
    assert res_off.status_code == 200, res_off.text
    by_model_off = {v["model"]: v for v in res_off.json()["variants"]}

    rot_off = by_model_off["ROTABLE MIX"]
    assert rot_off["is_rotated"] is False
    assert rot_off["can_rotate"] is True
    assert rot_off["applied_lienzos"] == 2
    assert Decimal(rot_off["fabric_linear_meters"]) == Decimal("4.6000")

    fix_off = by_model_off["SIN ROTACION"]
    assert fix_off["is_rotated"] is False
    assert fix_off["can_rotate"] is False
    assert fix_off["applied_lienzos"] == 2
