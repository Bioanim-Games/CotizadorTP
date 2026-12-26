"""Phase 2B tests: suppliers CRUD, code rename propagation + code_change_logs + VENDIDA freeze, tool/inline purchases, 11 tool statuses, and Modo Rápido per-model breakdown."""

from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi.testclient import TestClient

OWNER_HDR = {"Authorization": "Bearer dev-owner"}
ADMIN_HDR = {"Authorization": "Bearer dev-admin"}


def test_suppliers_code_rename_audit_and_vendida_immutability(client: TestClient) -> None:
    cats = client.get("/api/v1/catalog/categories", headers=OWNER_HDR).json()
    prod = client.post(
        "/api/v1/catalog/products",
        headers=OWNER_HDR,
        json={"product_code": "SENT10", "name": "SHEER TEST", "product_type": "SHEER", "fabric_category_id": cats[0]["id"]},
    ).json()
    fab = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "TL-SH-TST-BLA-300",
            "name": "Tela Sheer Test 300",
            "material_type": "FABRIC",
            "fabric_category_id": cats[0]["id"],
            "product_id": prod["id"],
            "roll_width_cm": 300,
            "model": "TESTMOD",
            "color_variant": "BLANCO",
            "base_unit_of_measure": "m",
            "roll_widths_cm": [300],
        },
    ).json()
    hw = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "TUB-ENR58-MAX",
            "name": "TRAMO TUBO ENROLLABLE 5.8 MTS",
            "material_type": "HARDWARE",
            "supplier_name": "Maxima Distribuidora",
            "pack_unit_of_measure": "PIEZA",
            "pack_yield": 5.8,
            "base_unit_of_measure": "m",
        },
    ).json()
    now_iso = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()
    client.post(
        "/api/v1/purchases",
        headers=OWNER_HDR,
        json={"material_id": fab["id"], "supplier_name": "Maxima Distribuidora", "quantity": 10, "unit_price_sin_iva": 100.0, "purchased_at": now_iso},
    )
    client.post(
        "/api/v1/purchases",
        headers=OWNER_HDR,
        json={"material_id": hw["id"], "supplier_name": "Maxima Distribuidora", "quantity": 5, "unit_price_sin_iva": 232.0, "purchased_at": now_iso},
    )

    # Create a quote using TUB-ENR58-MAX and lock it as VENDIDA
    q = client.post(
        "/api/v1/quotes",
        headers=OWNER_HDR,
        json={
            "client_name_snapshot": "Cliente Congelado",
            "blinds": [
                {
                    "product_id": prod["id"],
                    "material_id": fab["id"],
                    "width_cm": 180,
                    "height_cm": 180,
                    "bom_items_override": [{"material_id": hw["id"], "quantity": 2.0, "is_manual_edit": True}],
                }
            ],
        },
    ).json()
    client.post(f"/api/v1/quotes/{q['id']}/transition", headers=OWNER_HDR, json={"target_status": "ENVIADA"})
    client.post(f"/api/v1/quotes/{q['id']}/transition", headers=OWNER_HDR, json={"target_status": "VENDIDA"})

    # Check auto-seeded supplier MAX -> rename MAX to MXD
    suppliers = client.get("/api/v1/suppliers", headers=OWNER_HDR).json()
    max_sup = next(s for s in suppliers if s["code"] == "MAX")
    renamed = client.patch(
        f"/api/v1/suppliers/{max_sup['id']}",
        headers=ADMIN_HDR,
        json={"code": "MXD"},
    )
    assert renamed.status_code == 200, renamed.text
    assert renamed.json()["code"] == "MXD"
    assert renamed.json()["renamed_materials_count"] >= 1

    # Material and PurchaseRecord snapshot updated to TUB-ENR58-MXD
    mats = {m["id"]: m for m in client.get("/api/v1/catalog/materials", headers=OWNER_HDR).json()}
    assert mats[hw["id"]]["internal_code"] == "TUB-ENR58-MXD"
    purchases = client.get("/api/v1/purchases", headers=OWNER_HDR).json()
    hw_purchase = next(p for p in purchases if p["material_id"] == hw["id"])
    assert hw_purchase["internal_code_snapshot"] == "TUB-ENR58-MXD"
    assert Decimal(hw_purchase["unit_price_con_iva"]) == Decimal("269.1200")

    # VENDIDA quote snapshot MUST remain frozen with original TUB-ENR58-MAX!
    sold_quote = client.get(f"/api/v1/quotes/{q['id']}", headers=OWNER_HDR).json()
    assert sold_quote["bom_items"][0]["internal_code_snapshot"] == "TUB-ENR58-MAX"

    # Code change audit log records both SUPPLIER and MATERIAL renames
    history = client.get("/api/v1/catalog/code-history", headers=OWNER_HDR).json()
    assert any(h["entity_type"] == "SUPPLIER" and h["old_code"] == "MAX" and h["new_code"] == "MXD" for h in history)
    assert any(
        h["entity_type"] == "MATERIAL" and h["old_code"] == "TUB-ENR58-MAX" and h["new_code"] == "TUB-ENR58-MXD"
        for h in history
    )


def test_tool_and_inline_material_purchases_plus_11_tool_statuses(client: TestClient) -> None:
    now_iso = datetime.now(timezone.utc).isoformat()

    # Inline TOOL purchase creates tool in tools table + logs purchase with Con IVA
    t_pur = client.post(
        "/api/v1/purchases",
        headers=OWNER_HDR,
        json={
            "item_kind": "TOOL",
            "new_tool": {"code": "HER-TAL-01", "name": "Taladro Percutor Makita", "serial_number": "MK-991"},
            "supplier_name": "Ferretería Industrial",
            "quantity": 1,
            "unit_price_sin_iva": 2500.0,
            "purchased_at": now_iso,
        },
    )
    assert t_pur.status_code == 201, t_pur.text
    tp_data = t_pur.json()
    assert tp_data["item_kind"] == "TOOL"
    assert tp_data["tool_id"] is not None
    assert tp_data["internal_code_snapshot"] == "HER-TAL-01"
    assert tp_data["item_description_snapshot"] == "Taladro Percutor Makita"
    assert Decimal(tp_data["unit_price_con_iva"]) == Decimal("2900.0000")

    # Transition tool through extended statuses
    for st in ["MAINTENANCE_CLOSE", "REPAIR_NEEDED", "AT_REPAIR", "UNOPERATIONAL", "SOLD", "FUNCTIONAL"]:
        upd = client.patch(
            f"/api/v1/tools/{tp_data['tool_id']}/status",
            headers=OWNER_HDR,
            json={"status": st, "condition_notes": f"Nota {st}"},
        )
        assert upd.status_code == 200, upd.text
        assert upd.json()["status"] == st

    # Inline MATERIAL purchase creates material + updates stock
    m_pur = client.post(
        "/api/v1/purchases",
        headers=OWNER_HDR,
        json={
            "item_kind": "MATERIAL",
            "new_material": {
                "internal_code": "BRK-ESP-FER",
                "name": "BRACKET ESPECIAL TECHO",
                "material_type": "HARDWARE",
                "pack_unit_of_measure": "pza",
                "pack_yield": 1,
                "base_unit_of_measure": "pza",
            },
            "supplier_name": "Ferretería Industrial",
            "quantity": 20,
            "unit_price_sin_iva": 35.0,
            "purchased_at": now_iso,
        },
    )
    assert m_pur.status_code == 201, m_pur.text
    assert m_pur.json()["internal_code_snapshot"] == "BRK-ESP-FER"


def test_quick_quote_per_model_variants_and_edited_insumos(client: TestClient) -> None:
    cats = client.get("/api/v1/catalog/categories", headers=OWNER_HDR).json()
    prod = client.post(
        "/api/v1/catalog/products",
        headers=OWNER_HDR,
        json={"product_code": "SENT20", "name": "SHEER MULTI", "product_type": "SHEER", "fabric_category_id": cats[0]["id"]},
    ).json()
    m1 = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "TL-SH-MODA-BLA-300",
            "name": "Sheer ModA Blanco",
            "material_type": "FABRIC",
            "fabric_category_id": cats[0]["id"],
            "product_id": prod["id"],
            "roll_width_cm": 300,
            "model": "MODELO A",
            "color_variant": "BLANCO",
            "base_unit_of_measure": "m",
            "roll_widths_cm": [300],
        },
    ).json()
    m2 = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "TL-SH-MODB-GRI-300",
            "name": "Sheer ModB Gris",
            "material_type": "FABRIC",
            "fabric_category_id": cats[0]["id"],
            "product_id": prod["id"],
            "roll_width_cm": 300,
            "model": "MODELO B",
            "color_variant": "GRIS",
            "base_unit_of_measure": "m",
            "roll_widths_cm": [300],
        },
    ).json()
    now_iso = datetime.now(timezone.utc).isoformat()
    client.post(
        "/api/v1/purchases",
        headers=OWNER_HDR,
        json={"material_id": m1["id"], "supplier_name": "Maxima Distribuidora", "quantity": 10, "unit_price_sin_iva": 100.0, "purchased_at": now_iso},
    )
    client.post(
        "/api/v1/purchases",
        headers=OWNER_HDR,
        json={"material_id": m2["id"], "supplier_name": "Maxima Distribuidora", "quantity": 10, "unit_price_sin_iva": 180.0, "purchased_at": now_iso},
    )

    # All models split breakdown with custom insumo override
    res = client.post(
        "/api/v1/quick-quote/estimate",
        headers=OWNER_HDR,
        json={
            "approx_width_cm": 200,
            "approx_height_cm": 180,
            "product_id": prod["id"],
            "bom_items_override": [
                {"material_id": None, "custom_name": "Kit herraje rápido", "custom_unit": "jgo", "quantity": 1, "manual_unit_price": 120.0}
            ],
        },
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert len(data["variants"]) == 2
    assert {v["model"] for v in data["variants"]} == {"MODELO A", "MODELO B"}
    for v in data["variants"]:
        assert Decimal(v["hardware_cost"]) == Decimal("120.00")
        assert Decimal(v["unit_total_with_tax"]) > Decimal(v["unit_net_price"])

    # Filtered to MODELO B -> single variant (auto lienzos = 1)
    res_single = client.post(
        "/api/v1/quick-quote/estimate",
        headers=OWNER_HDR,
        json={"approx_width_cm": 200, "approx_height_cm": 180, "product_id": prod["id"], "model": "MODELO B"},
    )
    assert res_single.status_code == 200
    v_auto = res_single.json()["variants"][0]
    assert v_auto["model"] == "MODELO B"
    assert v_auto["applied_lienzos"] == 1

    # Explicit manual_lienzos=2 doubles fabric cost and sets applied_lienzos=2
    res_two = client.post(
        "/api/v1/quick-quote/estimate",
        headers=OWNER_HDR,
        json={
            "approx_width_cm": 200,
            "approx_height_cm": 180,
            "product_id": prod["id"],
            "model": "MODELO B",
            "manual_lienzos": 2,
        },
    )
    assert res_two.status_code == 200, res_two.text
    v_two = res_two.json()["variants"][0]
    assert v_two["applied_lienzos"] == 2
    assert Decimal(v_two["fabric_cost"]) == Decimal(v_auto["fabric_cost"]) * 2


def test_quick_quote_rotation_and_winner_only_warnings(client: TestClient) -> None:
    cats = client.get("/api/v1/catalog/categories", headers=OWNER_HDR).json()
    prod = client.post(
        "/api/v1/catalog/products",
        headers=OWNER_HDR,
        json={
            "product_code": "ROLT99",
            "name": "ROLLER ROTABLE TEST",
            "product_type": "ROLLER",
            "fabric_category_id": cats[0]["id"],
            "is_rotatable": True,
        },
    ).json()
    m_narrow = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "TL-RL-TST-IVO-200",
            "name": "Roller Test 200",
            "material_type": "FABRIC",
            "fabric_category_id": cats[0]["id"],
            "product_id": prod["id"],
            "roll_width_cm": 200,
            "model": "LONG TEST",
            "color_variant": "IVORY",
            "base_unit_of_measure": "m",
            "is_rotatable": True,
            "roll_widths_cm": [200],
        },
    ).json()
    m_wide = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "TL-RL-TST-IVO-250",
            "name": "Roller Test 250",
            "material_type": "FABRIC",
            "fabric_category_id": cats[0]["id"],
            "product_id": prod["id"],
            "roll_width_cm": 250,
            "model": "LONG TEST",
            "color_variant": "IVORY",
            "base_unit_of_measure": "m",
            "is_rotatable": True,
            "roll_widths_cm": [250],
        },
    ).json()
    m_fixed = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "TL-RL-FIX-BLA-200",
            "name": "Roller Fijo 200",
            "material_type": "FABRIC",
            "fabric_category_id": cats[0]["id"],
            "product_id": prod["id"],
            "roll_width_cm": 200,
            "model": "FIJO 200",
            "color_variant": "BLANCO",
            "base_unit_of_measure": "m",
            "is_rotatable": False,
            "roll_widths_cm": [200],
        },
    ).json()
    now_iso = datetime.now(timezone.utc).isoformat()
    for mid, price in [(m_narrow["id"], 100.0), (m_wide["id"], 120.0), (m_fixed["id"], 110.0)]:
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

    # Filtered to LONG TEST: 250 cm roll wins with rotation -> 200 cm discarded roll warning MUST NOT leak
    res_rot = client.post(
        "/api/v1/quick-quote/estimate",
        headers=OWNER_HDR,
        json={"approx_width_cm": 200, "approx_height_cm": 180, "product_id": prod["id"], "model": "LONG TEST"},
    )
    assert res_rot.status_code == 200, res_rot.text
    rot_data = res_rot.json()
    v_rot = rot_data["variants"][0]
    assert Decimal(v_rot["roll_width_cm"]) == Decimal("250.00")
    assert v_rot["calculated_lienzos"] == 1
    assert v_rot["applied_lienzos"] == 1
    assert v_rot["is_rotated"] is True
    assert Decimal(v_rot["fabric_linear_meters"]) == Decimal("2.2000")
    assert v_rot["warnings"] == []
    assert not any("200" in w for w in rot_data["warnings"])

    # Manual override to 2 lienzos on LONG TEST disables rotation and updates meters to 2 * 2.30 = 4.60 m
    res_override = client.post(
        "/api/v1/quick-quote/estimate",
        headers=OWNER_HDR,
        json={
            "approx_width_cm": 200,
            "approx_height_cm": 180,
            "product_id": prod["id"],
            "model": "LONG TEST",
            "manual_lienzos": 2,
        },
    )
    assert res_override.status_code == 200, res_override.text
    v_ov = res_override.json()["variants"][0]
    assert Decimal(v_ov["roll_width_cm"]) == Decimal("200.00")
    assert v_ov["applied_lienzos"] == 2
    assert v_ov["is_rotated"] is False
    assert Decimal(v_ov["fabric_linear_meters"]) == Decimal("4.6000")

    # Non-rotatable 200 cm model keeps its 2-lienzo warning in both variant and response
    res_fixed = client.post(
        "/api/v1/quick-quote/estimate",
        headers=OWNER_HDR,
        json={"approx_width_cm": 200, "approx_height_cm": 180, "product_id": prod["id"], "model": "FIJO 200"},
    )
    assert res_fixed.status_code == 200, res_fixed.text
    fixed_data = res_fixed.json()
    v_fix = fixed_data["variants"][0]
    assert v_fix["calculated_lienzos"] == 2
    assert v_fix["applied_lienzos"] == 2
    assert v_fix["is_rotated"] is False
    assert any("2 lienzos completos" in w for w in v_fix["warnings"])
    assert any("2 lienzos completos" in w for w in fixed_data["warnings"])
