"""Edge-case tests EC-01 through EC-11: 6-month pricing, clearances, rotation, lienzos, multi-blind, BOM."""

from datetime import datetime, timedelta, timezone
from decimal import Decimal
import uuid

from fastapi.testclient import TestClient


def _create_fabric(client: TestClient, code: str, name: str, roll_widths: list[float], rotatable: bool, max_w: float | None = None) -> dict:
    cats = client.get("/api/v1/catalog/categories").json()
    cat_id = cats[0]["id"]
    resp = client.post(
        "/api/v1/catalog/materials",
        json={
            "internal_code": code,
            "name": name,
            "material_type": "FABRIC",
            "fabric_category_id": cat_id,
            "base_unit_of_measure": "m",
            "is_rotatable": rotatable,
            "max_width_cm": max_w,
            "roll_widths_cm": roll_widths,
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def _add_purchase(client: TestClient, mat_id: str, price: float, days_ago: int, supplier: str = "Prov A") -> dict:
    dt = (datetime.now(timezone.utc) - timedelta(days=days_ago)).isoformat()
    resp = client.post(
        "/api/v1/purchases",
        json={
            "material_id": mat_id,
            "supplier_name": supplier,
            "quantity": 10,
            "unit_price_sin_iva": price,
            "purchased_at": dt,
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def test_ec01_ec02_ec03_six_month_lookback_pricing(client: TestClient) -> None:
    # EC-03: 0 purchases ever -> NO_HISTORY + warning
    mat_empty = _create_fabric(client, "T-EMPTY", "Tela Sin Compras", [300], False)
    assert mat_empty["effective_price"]["price_source"] == "NO_HISTORY"
    assert mat_empty["effective_price"]["stale_price_warning"] is True

    # EC-01: purchase older than 6 months (>185 days) -> HISTORICAL_FALLBACK + red Spanish warning
    mat_old = _create_fabric(client, "T-OLD", "Tela Vieja", [300], False)
    _add_purchase(client, mat_old["id"], 210.0, days_ago=200)
    prices = {p["material_id"]: p for p in client.get("/api/v1/pricing/effective").json()}
    assert prices[mat_old["id"]]["price_source"] == "HISTORICAL_FALLBACK"
    assert prices[mat_old["id"]]["stale_price_warning"] is True
    assert prices[mat_old["id"]]["warning_message"] == ">6 meses sin compra"
    assert Decimal(prices[mat_old["id"]]["effective_base_unit_price"]) == Decimal("210")

    # EC-02: 3 purchases in last 6 months ($120, $185, $140) -> picks HIGHEST ($185), not latest ($140)
    mat_multi = _create_fabric(client, "T-MAX", "Tela Multi", [300], False)
    _add_purchase(client, mat_multi["id"], 120.0, days_ago=150, supplier="P1")
    _add_purchase(client, mat_multi["id"], 185.0, days_ago=90, supplier="P2")
    _add_purchase(client, mat_multi["id"], 140.0, days_ago=1, supplier="P3")
    prices = {p["material_id"]: p for p in client.get("/api/v1/pricing/effective").json()}
    assert prices[mat_multi["id"]]["price_source"] == "LAST_6_MONTHS_MAX"
    assert prices[mat_multi["id"]]["stale_price_warning"] is False
    assert Decimal(prices[mat_multi["id"]]["effective_base_unit_price"]) == Decimal("185")


def test_ec04_ec05_clearances_and_30cm_tube_allowance(client: TestClient) -> None:
    fab = _create_fabric(client, "SENT02", "SHEER WOODEN", [300], False)
    _add_purchase(client, fab["id"], 300.0, days_ago=10)

    # EC-04: <10 cm clearance without reason -> 422
    bad = client.post(
        "/api/v1/quotes/calculate",
        json={
            "client_name_snapshot": "Cliente Prueba",
            "blinds": [{"material_id": fab["id"], "width_cm": 200, "height_cm": 180, "clearance_left_cm": 0}],
        },
    )
    assert bad.status_code == 422

    # EC-05: Default +10 cm ALL 4 sides + 30 cm tube -> width=220 cm, drop=180+10+10+30=230 cm
    ok = client.post(
        "/api/v1/quotes/calculate",
        json={
            "client_name_snapshot": "Cliente Prueba",
            "blinds": [{"material_id": fab["id"], "width_cm": 200, "height_cm": 180}],
        },
    )
    assert ok.status_code == 200, ok.text
    b = ok.json()["blinds"][0]
    assert Decimal(b["effective_width_cm"]) == Decimal("220")
    assert Decimal(b["effective_drop_cm"]) == Decimal("230")


def test_ec06_ec07_ec08_ec09_rotation_lienzos_and_limits(client: TestClient) -> None:
    rot_fab = _create_fabric(client, "ROLT05", "ROLLER SCREEN", [250], True)
    nonrot_fab = _create_fabric(client, "SENT02B", "SHEER NO ROT", [280], False, max_w=280)
    _add_purchase(client, rot_fab["id"], 200.0, days_ago=5)
    _add_purchase(client, nonrot_fab["id"], 300.0, days_ago=5)

    # EC-06 exact threshold: height=200 + 10 top + 10 bottom + 30 tube = 250.0 == roll 250 -> rotation ALLOWED
    r_ok = client.post(
        "/api/v1/quotes/calculate",
        json={
            "client_name_snapshot": "Rotacion Exacta",
            "blinds": [{"material_id": rot_fab["id"], "width_cm": 180, "height_cm": 200}],
        },
    ).json()["blinds"][0]
    assert r_ok["is_rotated"] is True
    assert r_ok["calculated_lienzos"] == 1
    assert Decimal(r_ok["fabric_linear_meters"]) == Decimal("2.0000")  # (180+20)/100

    # EC-06 exceeded by 0.1 cm: drop=250.1 > 250 -> rotation DENIED
    r_no = client.post(
        "/api/v1/quotes/calculate",
        json={
            "client_name_snapshot": "Rotacion Excedida",
            "blinds": [{"material_id": rot_fab["id"], "width_cm": 180, "height_cm": 200.1}],
        },
    ).json()["blinds"][0]
    assert r_no["is_rotated"] is False

    # EC-07: non-rotatable fabric with roll 280 >= drop 230 -> rotation DENIED
    nr = client.post(
        "/api/v1/quotes/calculate",
        json={
            "client_name_snapshot": "No Rotable",
            "blinds": [{"material_id": nonrot_fab["id"], "width_cm": 180, "height_cm": 180}],
        },
    ).json()["blinds"][0]
    assert nr["is_rotated"] is False

    # EC-08: width 304 + 20 = 324 cm > roll 280 -> 2 lienzos + physical limit warning
    wide = client.post(
        "/api/v1/quotes/calculate",
        json={
            "client_name_snapshot": "Ventana Ancha",
            "blinds": [{"material_id": nonrot_fab["id"], "width_cm": 304, "height_cm": 200}],
        },
    ).json()["blinds"][0]
    assert wide["calculated_lienzos"] == 2
    assert any("excede el límite físico" in w for w in wide["warnings"])

    # EC-09: manual lienzo override (force 2 lienzos on 180 cm blind) -> logs override
    ov = client.post(
        "/api/v1/quotes/calculate",
        json={
            "client_name_snapshot": "Manual Lienzos",
            "blinds": [
                {
                    "material_id": nonrot_fab["id"],
                    "width_cm": 180,
                    "height_cm": 180,
                    "manual_lienzos": 2,
                    "lienzo_override_reason": "Simetría visual solicitada por cliente",
                }
            ],
        },
    ).json()
    assert ov["has_manual_overrides"] is True
    assert ov["override_badge"] == "Cotización con modificaciones manuales"
    assert ov["blinds"][0]["applied_lienzos"] == 2


def test_ec10_multi_blind_optimization_and_ec11_bom_divergence(client: TestClient) -> None:
    fab = _create_fabric(client, "SHEER-OPT", "SHEER OPTIM", [250], False)
    _add_purchase(client, fab["id"], 200.0, days_ago=5)

    # EC-10: Two small blinds (100x150 -> eff 120x200, 110x160 -> eff 130x210): 120+130=250 <= 250 cm!
    # Baseline = 2.0 + 2.1 = 4.1 m; Optimized shared strip = max(2.0, 2.1) = 2.1 m (saves 2.0 m)
    res = client.post(
        "/api/v1/quotes/calculate",
        json={
            "client_name_snapshot": "Multi Persiana",
            "blinds": [
                {"material_id": fab["id"], "width_cm": 100, "height_cm": 150},
                {"material_id": fab["id"], "width_cm": 110, "height_cm": 160},
            ],
        },
    ).json()
    groups = res["multi_blind_optimization"]["groups"]
    assert len(groups) == 1
    assert Decimal(groups[0]["baseline_meters"]) == Decimal("4.1000")
    assert Decimal(groups[0]["optimized_meters"]) == Decimal("2.1000")
    assert Decimal(groups[0]["savings_meters"]) == Decimal("2.0000")

    # EC-11: Dynamic BOM divergence detection + custom variant creation
    tube = client.post(
        "/api/v1/catalog/materials",
        json={
            "internal_code": "INS01",
            "name": "TRAMO TUBO 5.8M",
            "material_type": "HARDWARE",
            "pack_unit_of_measure": "PIEZA",
            "pack_yield": 5.8,
            "base_unit_of_measure": "m",
        },
    ).json()
    _add_purchase(client, tube["id"], 275.86, days_ago=5)
    alt_tube = client.post(
        "/api/v1/catalog/materials",
        json={
            "internal_code": "INS03",
            "name": "TRAMO TUBO REFORZADO 6.1M",
            "material_type": "HARDWARE",
            "pack_unit_of_measure": "PIEZA",
            "pack_yield": 6.1,
            "base_unit_of_measure": "m",
        },
    ).json()
    _add_purchase(client, alt_tube["id"], 299.03, days_ago=5)

    tpl = client.post(
        "/api/v1/bom-templates",
        json={
            "code": "TMP-SHEER-STD",
            "name": "Plantilla Sheer Estándar",
            "fabric_category_id": fab["fabric_category_id"],
            "is_master": True,
            "items": [{"material_id": tube["id"], "calc_rule": "PER_LINEAR_METER_WIDTH", "quantity_factor": 1}],
        },
    ).json()
    swapped = client.post(
        "/api/v1/quotes/calculate",
        json={
            "client_name_snapshot": "BOM Swapped",
            "blinds": [
                {
                    "material_id": fab["id"],
                    "width_cm": 150,
                    "height_cm": 150,
                    "bom_template_id": tpl["id"],
                    "bom_items_override": [
                        {"material_id": alt_tube["id"], "quantity": 1.7, "override_reason": "Tubo reforzado"}
                    ],
                }
            ],
        },
    ).json()
    assert swapped["blinds"][0]["bom_diverged"] is True

    # Save custom variant template
    variant = client.post(
        "/api/v1/bom-templates",
        json={
            "code": "TMP-SHEER-WOODEN-CUSTOM",
            "name": "Variante Sheer Reforzada",
            "fabric_category_id": fab["fabric_category_id"],
            "is_master": False,
            "parent_template_id": tpl["id"],
            "items": [{"material_id": alt_tube["id"], "calc_rule": "PER_LINEAR_METER_WIDTH", "quantity_factor": 1}],
        },
    )
    assert variant.status_code == 201
    assert variant.json()["code"] == "TMP-SHEER-WOODEN-CUSTOM"
