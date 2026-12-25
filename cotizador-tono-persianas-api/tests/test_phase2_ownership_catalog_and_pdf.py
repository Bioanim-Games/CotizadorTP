"""Phase 2 tests: roles/admin, ownership & reassignment (incl. VENDIDA), draft delete, cancel/restore, catalog CRUD, custom/manual BOM, insumo codes, and multi-page PDF."""

from datetime import datetime, timedelta, timezone
from decimal import Decimal
import uuid

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from api.models.core import UserProfile
from api.models.enums import UserRole
from api.services.pdf_service import (
    _build_client_header_text,
    _resolve_observation_lines,
    paginate_quote_rows,
    render_quote_html,
)
from api.services.quote_calculator import format_client_product_name

OWNER_HDR = {"Authorization": "Bearer dev-owner"}
ADMIN_HDR = {"Authorization": "Bearer dev-admin"}
OP_HDR = {"Authorization": "Bearer dev-operator"}


def _seed_fabric_and_hardware(client: TestClient) -> tuple[dict, dict, dict]:
    cats = client.get("/api/v1/catalog/categories", headers=OWNER_HDR).json()
    prod = client.post(
        "/api/v1/catalog/products",
        headers=OWNER_HDR,
        json={
            "product_code": "SENT04",
            "name": "SHEER BLACKOUT WOODS",
            "product_type": "SHEER",
            "fabric_category_id": cats[0]["id"],
            "is_rotatable": False,
        },
    ).json()
    fab_260 = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "TL-SH-TER-STE-260",
            "name": "SHEER BLACKOUT WOODS TERRA STEEL 260",
            "material_type": "FABRIC",
            "fabric_category_id": cats[0]["id"],
            "product_id": prod["id"],
            "roll_width_cm": 260,
            "product_type": "SHEER",
            "model": "TERRA",
            "color_variant": "STEEL",
            "base_unit_of_measure": "m",
            "roll_widths_cm": [260],
        },
    ).json()
    fab_300 = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "TL-SH-TER-STE-300",
            "name": "SHEER BLACKOUT WOODS TERRA STEEL 300",
            "material_type": "FABRIC",
            "fabric_category_id": cats[0]["id"],
            "product_id": prod["id"],
            "roll_width_cm": 300,
            "product_type": "SHEER",
            "model": "TERRA",
            "color_variant": "STEEL",
            "base_unit_of_measure": "m",
            "roll_widths_cm": [300],
        },
    ).json()
    hw = client.post(
        "/api/v1/catalog/materials",
        headers=OWNER_HDR,
        json={
            "internal_code": "INS01",
            "name": "TRAMO TUBO ENROLLABLE 5.8 MTS",
            "material_type": "HARDWARE",
            "supplier_name": "Maxima Distribuidora",
            "pack_unit_of_measure": "PIEZA",
            "pack_yield": 5.8,
            "base_unit_of_measure": "m",
        },
    ).json()
    now_iso = (datetime.now(timezone.utc) - timedelta(days=5)).isoformat()
    old_iso = (datetime.now(timezone.utc) - timedelta(days=250)).isoformat()
    for mid, price, dt in [(fab_260["id"], 120.0, now_iso), (fab_300["id"], 150.0, now_iso), (hw["id"], 232.0, old_iso)]:
        client.post(
            "/api/v1/purchases",
            headers=OWNER_HDR,
            json={"material_id": mid, "supplier_name": "Maxima Distribuidora", "quantity": 10, "unit_price_sin_iva": price, "purchased_at": dt},
        )
    return prod, fab_260, hw


def test_roles_ownership_cross_visibility_delete_and_vendida_reassignment(
    client: TestClient, db_session: Session
) -> None:
    _prod, fab, _hw = _seed_fabric_and_hardware(client)

    # Ensure GET /users returns owner, admin, operator in dev mode
    users = client.get("/api/v1/users", headers=OWNER_HDR).json()
    roles = {u["role"] for u in users}
    assert {"owner", "admin", "operator"}.issubset(roles)

    # Create a second operator directly in DB to verify cross-operator locks
    op2_id = uuid.uuid4()
    db_session.add(
        UserProfile(
            id=op2_id,
            email="op2@tonopersianas.mx",
            full_name="Segundo Operador",
            role=UserRole.OPERATOR,
            operator_code="O2",
            is_active=True,
        )
    )
    db_session.commit()

    # Operator 1 creates a draft -> owner_user_id == Operator 1
    q = client.post(
        "/api/v1/quotes",
        headers=OP_HDR,
        json={
            "client_name_snapshot": "Cliente Propiedad",
            "blinds": [{"material_id": fab["id"], "width_cm": 180, "height_cm": 160}],
        },
    ).json()
    assert q["owner_operator_code"] == "OP"
    assert q["can_delete_draft"] is True

    # Admin (`admin` role) can see and edit / reassign Operator 1's quote
    admin_list = client.get("/api/v1/quotes", headers=ADMIN_HDR).json()
    assert any(item["id"] == q["id"] for item in admin_list)

    # Reassign to op2 by Operator 1 -> now Operator 1 loses write access, still sees it in list!
    reassigned = client.patch(
        f"/api/v1/quotes/{q['id']}/owner",
        headers=OP_HDR,
        json={"owner_user_id": str(op2_id)},
    )
    assert reassigned.status_code == 200
    assert reassigned.json()["owner_user_id"] == str(op2_id)

    # Operator 1 still sees the quote in GET /quotes (never hidden)
    op1_list = client.get("/api/v1/quotes", headers=OP_HDR).json()
    assert any(item["id"] == q["id"] for item in op1_list)

    # Operator 1 is BLOCKED (403) from editing, transitioning, deleting, or reassigning op2's quote
    assert client.patch(
        f"/api/v1/quotes/{q['id']}",
        headers=OP_HDR,
        json={"client_name_snapshot": "Intento", "blinds": [{"material_id": fab["id"], "width_cm": 180, "height_cm": 160}]},
    ).status_code == 403
    assert client.delete(f"/api/v1/quotes/{q['id']}", headers=OP_HDR).status_code == 403
    assert client.post(
        f"/api/v1/quotes/{q['id']}/transition",
        headers=OP_HDR,
        json={"target_status": "CANCELADA"},
    ).status_code == 403

    # Operator 1 CAN clone op2's quote -> new draft belongs to Operator 1
    cloned = client.post(f"/api/v1/quotes/{q['id']}/clone", headers=OP_HDR)
    assert cloned.status_code == 201
    clone_id = cloned.json()["id"]
    assert cloned.json()["owner_operator_code"] == "OP"

    # Operator 1 deletes their own unsent BORRADOR -> 204
    assert client.delete(f"/api/v1/quotes/{clone_id}", headers=OP_HDR).status_code == 204
    assert client.get(f"/api/v1/quotes/{clone_id}", headers=OP_HDR).status_code == 404

    # Admin marks op2's quote ENVIADA -> DELETE is now strictly blocked (409)
    sent = client.post(f"/api/v1/quotes/{q['id']}/transition", headers=ADMIN_HDR, json={"target_status": "ENVIADA"})
    assert sent.status_code == 200
    assert sent.json()["can_delete_draft"] is False
    assert client.delete(f"/api/v1/quotes/{q['id']}", headers=OWNER_HDR).status_code == 409

    # Reversible cancellation: ENVIADA -> CANCELADA -> restore -> ENVIADA (still non-deletable!)
    cancelled = client.post(
        f"/api/v1/quotes/{q['id']}/transition", headers=ADMIN_HDR, json={"target_status": "CANCELADA"}
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "CANCELADA"
    assert cancelled.json()["cancelled_from_status"] == "ENVIADA"

    restored = client.post(f"/api/v1/quotes/{q['id']}/restore", headers=ADMIN_HDR)
    assert restored.status_code == 200
    assert restored.json()["status"] == "ENVIADA"
    assert restored.json()["sent_at"] is not None
    assert client.delete(f"/api/v1/quotes/{q['id']}", headers=OWNER_HDR).status_code == 409

    # Mark VENDIDA -> Dueño/Admin CAN reassign owner_user_id even on VENDIDA, while edits stay locked!
    sold = client.post(f"/api/v1/quotes/{q['id']}/transition", headers=OWNER_HDR, json={"target_status": "VENDIDA"})
    assert sold.status_code == 200

    op_profile = next(u for u in users if u["role"] == "operator")
    vendida_reassign = client.patch(
        f"/api/v1/quotes/{q['id']}/owner",
        headers=ADMIN_HDR,
        json={"owner_user_id": op_profile["id"]},
    )
    assert vendida_reassign.status_code == 200, vendida_reassign.text
    assert vendida_reassign.json()["owner_user_id"] == op_profile["id"]

    # Operator CANNOT reassign a VENDIDA quote even if they are the owner
    assert client.patch(
        f"/api/v1/quotes/{q['id']}/owner",
        headers=OP_HDR,
        json={"owner_user_id": str(op2_id)},
    ).status_code == 403


def test_catalog_crud_insumo_code_migration_and_bom_overrides(client: TestClient) -> None:
    prod, fab, hw = _seed_fabric_and_hardware(client)

    # Migrate legacy INS01 -> TUB-ENR58-MAX
    mig = client.post("/api/v1/catalog/materials/migrate-insumo-codes", headers=ADMIN_HDR)
    assert mig.status_code == 200
    assert mig.json()["updated"] >= 1
    mats = {m["id"]: m for m in client.get("/api/v1/catalog/materials", headers=OWNER_HDR).json()}
    assert mats[hw["id"]]["internal_code"] == "TUB-ENR58-MAX"
    assert mats[hw["id"]]["supplier_name"] == "Maxima Distribuidora"

    # Update & delete FinalProduct + BomTemplate
    upd = client.patch(
        f"/api/v1/catalog/products/{prod['id']}",
        headers=ADMIN_HDR,
        json={"name": "SHEER BLACKOUT WOODS PRO"},
    )
    assert upd.status_code == 200
    assert upd.json()["name"] == "SHEER BLACKOUT WOODS PRO"

    tpl = client.post(
        "/api/v1/bom-templates",
        headers=OWNER_HDR,
        json={
            "code": "TMP-DELETE-ME",
            "name": "Temporal",
            "is_master": False,
            "items": [{"material_id": hw["id"], "calc_rule": "PER_BLIND", "quantity_factor": 1}],
        },
    ).json()
    del_tpl = client.delete(f"/api/v1/bom-templates/{tpl['id']}", headers=ADMIN_HDR)
    assert del_tpl.status_code == 200
    assert del_tpl.json()["deleted"] is True

    # Manual BOM unit price override (ignores stale >6m rule) + Custom free-text insumo (material_id=None)
    calc = client.post(
        "/api/v1/quotes",
        headers=OWNER_HDR,
        json={
            "client_name_snapshot": "Cliente Insumos Manuales",
            "blinds": [
                {
                    "product_id": prod["id"],
                    "material_id": fab["id"],
                    "manual_material_override": True,
                    "width_cm": 200,
                    "height_cm": 180,
                    "bom_items_override": [
                        {
                            "material_id": hw["id"],
                            "quantity": 2.2,
                            "manual_unit_price": 50.0,
                            "is_manual_edit": True,
                        },
                        {
                            "material_id": None,
                            "custom_name": "Soporte especial techo alto",
                            "custom_unit": "jgo",
                            "quantity": 2,
                            "manual_unit_price": 75.0,
                            "is_manual_edit": True,
                        },
                    ],
                }
            ],
        },
    )
    assert calc.status_code == 201, calc.text
    data = calc.json()
    boms = data["bom_items"]
    assert len(boms) == 2
    manual_cat = next(x for x in boms if not x["is_custom_item"])
    custom_item = next(x for x in boms if x["is_custom_item"])
    assert Decimal(manual_cat["manual_unit_price"]) == Decimal("50.0000")
    assert Decimal(manual_cat["line_cost"]) == Decimal("110.00")
    assert manual_cat["stale_price_warning"] is False
    assert custom_item["material_id"] is None
    assert custom_item["material_name_snapshot"] == "Soporte especial techo alto"
    assert Decimal(custom_item["line_cost"]) == Decimal("150.00")


def test_clean_product_name_and_multipage_pdf_cumulative_subtotals(client: TestClient) -> None:
    # Product name deduplication
    assert (
        format_client_product_name("REPARACION SHEER BLACKOUT (GRUESA)", "BLACKOUT (GRUESA)", "ESTANDAR")
        == "REPARACION SHEER BLACKOUT (GRUESA)"
    )
    assert (
        format_client_product_name("SHEER BLACKOUT WOODS", "TERRA", "STEEL")
        == "SHEER BLACKOUT WOODS TERRA STEEL"
    )

    # Pagination algorithm with 15 rows -> 2 pages with cumulative subtotals
    fake_rows = [
        {"code": "SENT04", "description_full": f"Persiana #{i}", "quantity_display": "1", "unit_price": 1000.0, "line_total": 1000.0, "price_per_m2": 500.0}
        for i in range(1, 16)
    ]
    pages = paginate_quote_rows(fake_rows)
    assert len(pages) == 2
    assert pages[0]["is_final_page"] is False
    assert pages[0]["cumulative_subtotal"] == 14000.0
    assert pages[1]["is_final_page"] is True
    assert pages[1]["brought_forward"] == 14000.0
    assert pages[1]["cumulative_subtotal"] == 15000.0

    # End-to-end multi-page PDF generation via WeasyPrint
    prod, fab, _hw = _seed_fabric_and_hardware(client)
    q = client.post(
        "/api/v1/quotes",
        headers=OWNER_HDR,
        json={
            "client_name_snapshot": "Cliente Multipagina",
            "blinds": [
                {"product_id": prod["id"], "material_id": fab["id"], "room_label": f"HAB {i}", "width_cm": 150, "height_cm": 150}
                for i in range(1, 13)
            ],
        },
    ).json()
    pdf_resp = client.post(
        f"/api/v1/quotes/{q['id']}/pdf",
        headers=OWNER_HDR,
        json={"confirm_manual_overrides": False},
    )
    assert pdf_resp.status_code == 200
    assert pdf_resp.content.startswith(b"%PDF")


def test_pdf_client_address_and_multiline_observations(client: TestClient, db_session: Session) -> None:
    from api.services.quote_lifecycle_service import get_quote_full
    from api.services.seed_service import ensure_default_settings

    # Unit checks for header & observation helpers
    assert _build_client_header_text("ALEX GORDILLO", "Av. Patria 1420, Zapopan") == "ALEX GORDILLO, Av. Patria 1420, Zapopan"
    assert _build_client_header_text("ALEX GORDILLO", "   ") == "ALEX GORDILLO"
    assert _build_client_header_text("ALEX GORDILLO", None) == "ALEX GORDILLO"

    defaults = ["PA - PLANTA ALTA", "PB - PLANTA BAJA"]
    assert _resolve_observation_lines("Linea 1\n\n  Linea 2  ", defaults) == ["Linea 1", "Linea 2"]
    assert _resolve_observation_lines("", defaults) == []
    assert _resolve_observation_lines(None, defaults) == defaults

    # Render HTML verification with address + custom multiline observations vs empty observations
    prod, fab, _hw = _seed_fabric_and_hardware(client)
    q_with = client.post(
        "/api/v1/quotes",
        headers=OWNER_HDR,
        json={
            "client_name_snapshot": "ALEX GORDILLO",
            "client_address_snapshot": "Av. Patria 1420, Zapopan",
            "observations": "PA - PLANTA ALTA\nRequiere escalera",
            "blinds": [{"product_id": prod["id"], "material_id": fab["id"], "width_cm": 150, "height_cm": 150}],
        },
    ).json()
    settings = ensure_default_settings(db_session)
    profile = {
        "brand_name": settings.brand_name,
        "slogan": settings.slogan,
        "values_line": settings.values_line,
        "commercial_terms": settings.commercial_terms,
        "payment_methods": settings.payment_methods,
        "contact_info": settings.contact_info,
        "default_observations": settings.default_observations,
        "promo_banner_config": settings.promo_banner_config,
    }
    html_with = render_quote_html(get_quote_full(db_session, uuid.UUID(q_with["id"])), profile, [])
    assert "ALEX GORDILLO, Av. Patria 1420, Zapopan" in html_with
    assert "<div>PA - PLANTA ALTA</div>" in html_with
    assert "<div>Requiere escalera</div>" in html_with
    assert "PB - PLANTA BAJA" not in html_with

    q_empty = client.post(
        "/api/v1/quotes",
        headers=OWNER_HDR,
        json={
            "client_name_snapshot": "SIN DIRECCION",
            "client_address_snapshot": "",
            "observations": "",
            "blinds": [{"product_id": prod["id"], "material_id": fab["id"], "width_cm": 150, "height_cm": 150}],
        },
    ).json()
    html_empty = render_quote_html(get_quote_full(db_session, uuid.UUID(q_empty["id"])), profile, [])
    assert '<span class="name">SIN DIRECCION</span>' in html_empty
    assert '<div class="obs-title">OBSERVACIONES</div>' not in html_empty
