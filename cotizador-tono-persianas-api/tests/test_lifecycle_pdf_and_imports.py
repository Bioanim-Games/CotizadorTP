"""Edge-case tests EC-12 through EC-21: VENDIDA lock, clone, PDF gate/fallback, tax+discount, mass importer."""

from datetime import datetime, timedelta, timezone
from decimal import Decimal
import io

from fastapi.testclient import TestClient
from openpyxl import Workbook
import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session


def _setup_fabric_with_price(client: TestClient, code: str, price: float, days_ago: int = 10) -> dict:
    cats = client.get("/api/v1/catalog/categories").json()
    fab = client.post(
        "/api/v1/catalog/materials",
        json={
            "internal_code": code,
            "name": f"SHEER {code}",
            "material_type": "FABRIC",
            "fabric_category_id": cats[0]["id"],
            "base_unit_of_measure": "m",
            "roll_widths_cm": [300],
        },
    ).json()
    client.post(
        "/api/v1/purchases",
        json={
            "material_id": fab["id"],
            "supplier_name": "Prov",
            "quantity": 20,
            "unit_price_sin_iva": price,
            "purchased_at": (datetime.now(timezone.utc) - timedelta(days=days_ago)).isoformat(),
        },
    )
    return fab


def test_ec12_ec13_vendida_immutability_and_clone_refresh(client: TestClient, db_session: Session) -> None:
    fab = _setup_fabric_with_price(client, "SENT02", 150.0)
    q = client.post(
        "/api/v1/quotes",
        json={
            "client_name_snapshot": "Alex Gordillo",
            "blinds": [{"material_id": fab["id"], "room_label": "RECA JUGUETES", "width_cm": 200, "height_cm": 180}],
        },
    ).json()
    orig_total = Decimal(q["total_amount"])

    # Transition BORRADOR -> ENVIADA -> VENDIDA
    r1 = client.post(f"/api/v1/quotes/{q['id']}/transition", json={"target_status": "ENVIADA"})
    assert r1.status_code == 200
    assert r1.json()["yearly_seq"] == 1
    assert r1.json()["folio_display"].endswith("-01")

    r2 = client.post(f"/api/v1/quotes/{q['id']}/transition", json={"target_status": "VENDIDA"})
    assert r2.status_code == 200

    # EC-12 API lock: PATCH on VENDIDA returns 409
    patch_res = client.patch(
        f"/api/v1/quotes/{q['id']}",
        json={"client_name_snapshot": "Intento Edicion", "blinds": []},
    )
    assert patch_res.status_code == 409

    # EC-12 DB trigger lock: raw SQL UPDATE on VENDIDA quote raises IntegrityError
    with pytest.raises(IntegrityError):
        db_session.execute(
            text("UPDATE quotes SET client_name_snapshot = 'HACK' WHERE id = :qid"),
            {"qid": q["id"].replace("-", "")},
        )
        db_session.commit()
    db_session.rollback()

    # EC-13: Purchase price rises $150 -> $200; Clone creates NEW folio & refreshes price while original stays frozen
    client.post(
        "/api/v1/purchases",
        json={
            "material_id": fab["id"],
            "supplier_name": "Prov Nuevo",
            "quantity": 10,
            "unit_price_sin_iva": 200.0,
            "purchased_at": datetime.now(timezone.utc).isoformat(),
        },
    )
    cloned = client.post(f"/api/v1/quotes/{q['id']}/clone")
    assert cloned.status_code == 201, cloned.text
    c_data = cloned.json()
    assert c_data["status"] == "BORRADOR"
    assert c_data["folio_base"] != q["folio_base"]
    assert c_data["yearly_seq"] is None
    assert Decimal(c_data["total_amount"]) > orig_total

    orig_check = client.get(f"/api/v1/quotes/{q['id']}").json()
    assert Decimal(orig_check["total_amount"]) == orig_total


def test_ec14_ec15_ec16_ec17_override_pdf_tax_discount_and_fallback(client: TestClient) -> None:
    fab = _setup_fabric_with_price(client, "SENT03", 200.0)

    # EC-15: Discount 10% + IVA 16% AFTER discount vs IVA OFF
    q_tax_on = client.post(
        "/api/v1/quotes",
        json={
            "client_name_snapshot": "Cliente IVA",
            "discount_code": "DESC10",
            "discount_label": "PROMOCIÓN DESCUENTO 10%",
            "discount_type": "PERCENT",
            "discount_value": 10,
            "tax_enabled": True,
            "tax_rate": 0.16,
            "blinds": [{"material_id": fab["id"], "width_cm": 200, "height_cm": 180}],
            "service_items": [
                {"code_snapshot": "VZ", "description": "VISITA PARA INSTALACIÓN", "quantity": 1, "unit_price": 200}
            ],
        },
    ).json()
    sub = Decimal(q_tax_on["subtotal_amount"])
    disc = Decimal(q_tax_on["discount_amount"])
    base = Decimal(q_tax_on["taxable_base"])
    iva = Decimal(q_tax_on["tax_amount"])
    assert base == (sub - disc).quantize(Decimal("0.01"))
    assert iva == (base * Decimal("0.16")).quantize(Decimal("0.01"))
    assert Decimal(q_tax_on["total_amount"]) == (base + iva).quantize(Decimal("0.01"))

    q_tax_off = client.post(
        "/api/v1/quotes/calculate",
        json={
            "client_name_snapshot": "Cliente Sin IVA",
            "tax_enabled": False,
            "blinds": [{"material_id": fab["id"], "width_cm": 200, "height_cm": 180}],
        },
    ).json()
    assert Decimal(q_tax_off["tax_amount"]) == Decimal("0.00")

    # EC-14: Overridden quote blocks PDF export until confirm_manual_overrides=true
    q_ov = client.post(
        "/api/v1/quotes",
        json={
            "client_name_snapshot": "Cliente Override",
            "manual_total_amount": 5000,
            "total_override_reason": "Ajuste comercial autorizado",
            "blinds": [{"material_id": fab["id"], "width_cm": 200, "height_cm": 180}],
        },
    ).json()
    assert q_ov["has_manual_overrides"] is True

    blocked = client.post(f"/api/v1/quotes/{q_ov['id']}/pdf", json={"confirm_manual_overrides": False})
    assert blocked.status_code == 409

    ok_pdf = client.post(f"/api/v1/quotes/{q_ov['id']}/pdf", json={"confirm_manual_overrides": True})
    assert ok_pdf.status_code == 200
    assert ok_pdf.content.startswith(b"%PDF")
    assert ok_pdf.headers["X-Folio-Display"].endswith("-01")

    # EC-16 & EC-17: Second quote uploads offline fallback PDF -> assigns sequential -02 & downloads cleanly
    fake_pdf = "%PDF-1.4\n%Toño Persianas Offline Fallback\n%%EOF\n".encode("utf-8")
    up = client.post(
        f"/api/v1/quotes/{q_tax_on['id']}/pdf/upload",
        files={"file": ("fallback.pdf", fake_pdf, "application/pdf")},
        data={"confirm_manual_overrides": "false"},
    )
    assert up.status_code == 201, up.text
    assert up.json()["source_type"] == "PWA_FALLBACK"
    assert up.json()["folio_display_snapshot"].endswith("-02")

    dl = client.get(f"/api/v1/quotes/{q_tax_on['id']}/pdf")
    assert dl.status_code == 200
    assert dl.content == fake_pdf

    # Yearly stats endpoint works for Owner
    stats = client.get("/api/v1/quotes/stats/yearly").json()
    assert stats["total"] == 2


def test_ec18_ec19_ec20_ec21_safe_mass_uploader(client: TestClient) -> None:
    # Downloadable Spanish template works
    tpl_resp = client.get("/api/v1/imports/template")
    assert tpl_resp.status_code == 200
    assert len(tpl_resp.content) > 500

    # Build initial workbook with 1 new material + 1 purchase
    wb1 = Workbook()
    ws_cat = wb1.active
    ws_cat.title = "Catalogo_Materiales"
    ws_cat.append(["codigo", "nombre", "tipo_material", "modelo", "color_variante", "ancho_rollo_cm", "ancho_max_cm"])
    ws_cat.append(["SENT99", "SHEER DEMO OXFORD", "FABRIC", "DEMO", "OXFORD", 300, 260])
    ws_pur = wb1.create_sheet("Historial_Compras")
    ws_pur.append(["codigo", "modelo", "color_variante", "proveedor", "cantidad", "precio_sin_iva", "fecha_compra"])
    ws_pur.append(["SENT99", "DEMO", "OXFORD", "Prov1", 10, 250.0, datetime.now(timezone.utc).strftime("%Y-%m-%d")])
    buf1 = io.BytesIO()
    wb1.save(buf1)

    p1 = client.post(
        "/api/v1/imports/preview",
        files={"file": ("carga1.xlsx", buf1.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    ).json()
    assert p1["summary"]["new_catalog_count"] == 1
    assert p1["summary"]["append_purchases_count"] == 1

    a1 = client.post(
        "/api/v1/imports/apply",
        json={"preview_session_id": p1["preview_session_id"], "apply_updates": False},
    )
    assert a1.status_code == 200
    assert a1.json()["inserted_count"] == 1
    assert a1.json()["appended_purchases_count"] == 1

    # Second workbook: 1 NEW material + 1 CHANGED material (max_width 260->280) + 1 NEW higher price purchase for SENT99
    wb2 = Workbook()
    ws_cat2 = wb2.active
    ws_cat2.title = "Catalogo_Materiales"
    ws_cat2.append(["codigo", "nombre", "tipo_material", "modelo", "color_variante", "ancho_rollo_cm", "ancho_max_cm"])
    ws_cat2.append(["SENT99", "SHEER DEMO OXFORD", "FABRIC", "DEMO", "OXFORD", 300, 280])
    ws_cat2.append(["SENT99", "SHEER DEMO KAKHY", "FABRIC", "DEMO", "KAKHY", 260, 260])  # Same code, different variant!
    ws_pur2 = wb2.create_sheet("Historial_Compras")
    ws_pur2.append(["codigo", "modelo", "color_variante", "proveedor", "cantidad", "precio_sin_iva", "fecha_compra"])
    ws_pur2.append(["SENT99", "DEMO", "OXFORD", "Prov1", 10, 250.0, datetime.now(timezone.utc).strftime("%Y-%m-%d")])  # exact dup -> skip
    ws_pur2.append(["SENT99", "DEMO", "OXFORD", "Prov1", 10, 310.0, datetime.now(timezone.utc).strftime("%Y-%m-%d")])  # new price -> APPEND!
    buf2 = io.BytesIO()
    wb2.save(buf2)

    p2 = client.post(
        "/api/v1/imports/preview",
        files={"file": ("carga2.xlsx", buf2.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    ).json()
    assert p2["summary"]["new_catalog_count"] == 1
    assert p2["summary"]["changed_records_count"] == 1
    assert p2["summary"]["append_purchases_count"] == 1
    assert p2["summary"]["unchanged_count"] == 1

    # EC-19: apply_updates=true WITHOUT confirm_permanent_override=true -> 409 Conflict!
    blocked_upd = client.post(
        "/api/v1/imports/apply",
        json={
            "preview_session_id": p2["preview_session_id"],
            "apply_updates": True,
            "confirm_permanent_override": False,
        },
    )
    assert blocked_upd.status_code == 409

    # EC-18: apply_updates=false -> adds ONLY new variant & new price purchase, leaves OXFORD max_width=260 untouched!
    safe_apply = client.post(
        "/api/v1/imports/apply",
        json={
            "preview_session_id": p2["preview_session_id"],
            "apply_updates": False,
            "confirm_permanent_override": False,
        },
    )
    assert safe_apply.status_code == 200
    assert safe_apply.json()["inserted_count"] == 1
    assert safe_apply.json()["appended_purchases_count"] == 1
    assert safe_apply.json()["updated_count"] == 0

    mats = [m for m in client.get("/api/v1/catalog/materials").json() if m["internal_code"] == "SENT99"]
    assert len(mats) == 2  # Shared internal_code across OXFORD & KAKHY with unique UUID ids!
    oxford = next(m for m in mats if m["color_variant"] == "OXFORD")
    assert Decimal(oxford["max_width_cm"]) == Decimal("260")  # Unchanged!

    # EC-20 & EC-21: Purchase history has 2 separate rows (unique IDs) and 6-month effective price jumped to $310!
    purchases = client.get("/api/v1/purchases", params={"material_id": oxford["id"]}).json()
    assert len(purchases) == 2
    assert Decimal(oxford["effective_price"]["effective_base_unit_price"]) == Decimal("310")

    # EC-19 part 2: Re-preview and apply with confirm_permanent_override=true -> updates max_width to 280!
    p3 = client.post(
        "/api/v1/imports/preview",
        files={"file": ("carga2.xlsx", buf2.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    ).json()
    confirmed = client.post(
        "/api/v1/imports/apply",
        json={
            "preview_session_id": p3["preview_session_id"],
            "apply_updates": True,
            "confirm_permanent_override": True,
        },
    )
    assert confirmed.status_code == 200
    assert confirmed.json()["updated_count"] == 1
    assert confirmed.json()["permanent_override_confirmed"] is True
    mats_after = [m for m in client.get("/api/v1/catalog/materials").json() if m["color_variant"] == "OXFORD"]
    assert Decimal(mats_after[0]["max_width_cm"]) == Decimal("280")
