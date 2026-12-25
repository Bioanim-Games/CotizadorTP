"""Edge-case tests EC-22 through EC-30: deferred meaningful folio, phone digit inversion, size-aware pricing, 1:1 PDF, 7-sheet import."""

from datetime import datetime, timedelta, timezone
from decimal import Decimal
import io

from fastapi.testclient import TestClient
from openpyxl import Workbook


def _add_fabric(
    client: TestClient,
    code: str,
    name: str,
    roll_width_cm: float,
    product_type: str = "SHEER",
    model: str = "WOODEN",
    color: str = "OXFORD",
    mat_type: str = "FABRIC",
) -> dict:
    cats = client.get("/api/v1/catalog/categories").json()
    resp = client.post(
        "/api/v1/catalog/materials",
        json={
            "internal_code": code,
            "name": name,
            "material_type": mat_type,
            "fabric_category_id": cats[0]["id"],
            "product_type": product_type,
            "model": model,
            "color_variant": color,
            "base_unit_of_measure": "m",
            "roll_widths_cm": [roll_width_cm],
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def _buy(client: TestClient, mat_id: str, price: float, days_ago: int, supplier: str = "Maxima") -> None:
    resp = client.post(
        "/api/v1/purchases",
        json={
            "material_id": mat_id,
            "supplier_name": supplier,
            "quantity": 10,
            "unit_price_sin_iva": price,
            "purchased_at": (datetime.now(timezone.utc) - timedelta(days=days_ago)).isoformat(),
        },
    )
    assert resp.status_code == 201, resp.text


def test_ec22_ec23_ec24_ec25_ec26_deferred_meaningful_folio_and_contact_fields(client: TestClient) -> None:
    sheer = _add_fabric(client, "SENT02", "SHEER WOODEN OXFORD", 300, product_type="SHEER")
    repair = _add_fabric(
        client, "REPT02", "REPARACION SHEER", 300, product_type="REPARACION SHEER", mat_type="REPAIR"
    )
    _buy(client, sheer["id"], 120.0, days_ago=10)
    _buy(client, repair["id"], 100.0, days_ago=10)

    # EC-22 & EC-26: Draft has is_folio_finalized=False, yearly_seq=None, saves address & phone
    q1 = client.post(
        "/api/v1/quotes",
        json={
            "client_name_snapshot": "Alex Gordillo",
            "client_address_snapshot": "Misión del Bosque 458, Zapopan",
            "client_phone_snapshot": "(33) 3377 3415",
            "blinds": [{"material_id": sheer["id"], "width_cm": 200, "height_cm": 180, "quantity": 3}],
        },
    ).json()
    assert q1["is_folio_finalized"] is False
    assert q1["yearly_seq"] is None
    assert q1["client_address_snapshot"] == "Misión del Bosque 458, Zapopan"
    assert q1["client_phone_snapshot"] == "(33) 3377 3415"

    # EC-23: Finalize -> [YY]TP[MM]-3SH-AGOR54-AP-01 (5=last digit, 4=3rd-from-last of 3333773415)
    fin1 = client.post(f"/api/v1/quotes/{q1['id']}/finalize").json()
    assert fin1["is_folio_finalized"] is True
    assert fin1["yearly_seq"] == 1
    assert "-3SH-AGOR54-AP-01" in fin1["folio_display"]

    # EC-24 & EC-25: Repair with blank phone created by Operator -> -1RP-CRUI-OP-02
    q2 = client.post(
        "/api/v1/quotes",
        headers={"Authorization": "Bearer dev-operator"},
        json={
            "client_name_snapshot": "Carlos Ruiz",
            "blinds": [{"material_id": repair["id"], "width_cm": 170, "height_cm": 170, "quantity": 1}],
        },
    ).json()
    fin2 = client.post(
        f"/api/v1/quotes/{q2['id']}/finalize", headers={"Authorization": "Bearer dev-operator"}
    ).json()
    assert fin2["yearly_seq"] == 2
    assert "-1RP-CRUI-OP-02" in fin2["folio_display"]


def test_ec27_ec28_size_aware_latest_fallback_and_sibling_suggestion(client: TestClient) -> None:
    # Same code SENT02 in TWO different roll sizes: 2.60 m (stale) vs 3.00 m (recent)
    fab_260 = _add_fabric(client, "SENT02", "SHEER WOODEN KAKHY", 260, color="KAKHY")
    fab_300 = _add_fabric(client, "SENT02", "SHEER WOODEN OXFORD", 300, color="OXFORD")

    # EC-28: 2.60m has 2 old purchases (>6m): $150 (12m ago) and $110 (8m ago) -> latest available ($110)
    _buy(client, fab_260["id"], 150.0, days_ago=365, supplier="Old1")
    _buy(client, fab_260["id"], 110.0, days_ago=240, supplier="Old2")

    # 3.00m was bought 10 days ago at $135
    _buy(client, fab_300["id"], 135.0, days_ago=10, supplier="Recent")

    prices = {p["material_id"]: p for p in client.get("/api/v1/pricing/effective").json()}
    p260 = prices[fab_260["id"]]
    assert p260["stale_price_warning"] is True
    assert p260["warning_message"] == ">6 meses sin compra"
    assert Decimal(p260["effective_base_unit_price"]) == Decimal("110")  # Latest available, NOT silently 135!
    # EC-27: Non-intrusive sibling-size suggestion points to 3.00 m at $135
    sib = p260["sibling_size_suggestion"]
    assert sib is not None
    assert Decimal(sib["recent_max_base_unit_price"]) == Decimal("135")
    assert "3.00 m" in sib["suggestion_message"]


def test_ec29_ec30_server_pdf_assets_and_7sheet_workbook_importer(client: TestClient) -> None:
    fab = _add_fabric(client, "SENT09", "SHEER TEST PDF", 300)
    _buy(client, fab["id"], 140.0, days_ago=5)
    q = client.post(
        "/api/v1/quotes",
        json={
            "client_name_snapshot": "Alex Gordillo",
            "client_phone_snapshot": "3333773415",
            "blinds": [{"material_id": fab["id"], "width_cm": 234, "height_cm": 180}],
            "service_items": [
                {"code_snapshot": "VZ", "description": "VISITA PARA INSTALACIÓN", "quantity": 1, "unit_price": 200}
            ],
        },
    ).json()
    pdf_resp = client.post(f"/api/v1/quotes/{q['id']}/pdf", json={"confirm_manual_overrides": False})
    assert pdf_resp.status_code == 200
    assert pdf_resp.content.startswith(b"%PDF")
    assert len(pdf_resp.content) > 10000  # Embedded real logo + Citibanamex banner!

    # EC-30: Real workbook column format with Excel serial date + mismatched roll sizes under same code
    wb = Workbook()
    ws_t = wb.active
    ws_t.title = "Telas_y_Productos"
    ws_t.append(["Código", "Tipo Producto", "Modelo", "Color / Variante", "Ancho Rollo (m)", "Es Rotable"])
    ws_t.append(["SENT77", "SHEER", "WOODEN", "OXFORD", 3.0, "NO"])
    ws_t.append(["SENT77", "SHEER", "WOODEN", "KAKHY", 2.6, "NO"])
    ws_i = wb.create_sheet("Insumos_y_Componentes")
    ws_i.append(["Código Insumo", "Descripción / Concepto", "Unidad de Medida", "Precio Sin IVA (MXN)", "Precio Con IVA (MXN)", "Precio por Metro/Pza Base"])
    ws_i.append(["INS88", "TRAMO TUBO SHEER 5.8 MTS", "PIEZA", 232.0, 269.12, "$40.00 / m"])
    ws_h = wb.create_sheet("Historial_Compras")
    ws_h.append(["Fecha", "Código_Material", "Descripción_Insumo_Tela", "Categoría", "Unidad_Medida", "Precio_Unitario_Sin_IVA_MXN", "Precio_Con_IVA_MXN", "Folio_Origen_Proveedor", "Proveedor"])
    ws_h.append([46360.0, "INS88", "Tubo Sheer 5.8m", "Insumos", "TRAMO", 232.0, 269.12, "77701", "Maxima Distribuidora"])

    buf = io.BytesIO()
    wb.save(buf)
    prev = client.post(
        "/api/v1/imports/preview",
        files={"file": ("maestra.xlsx", buf.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    ).json()
    assert prev["summary"]["new_catalog_count"] == 3
    assert prev["summary"]["append_purchases_count"] == 1
    assert prev["warning_message"] and "SENT77" in prev["warning_message"]


def test_ec31_ec32_ec33_two_layer_product_and_auto_cloth_sku_selection(client: TestClient) -> None:
    cats = client.get("/api/v1/catalog/categories").json()
    prod = client.post(
        "/api/v1/catalog/products",
        json={
            "product_code": "SENT02",
            "name": "SHEER WOODEN",
            "product_type": "SHEER",
            "fabric_category_id": cats[0]["id"],
            "is_rotatable": False,
        },
    )
    assert prod.status_code == 201, prod.text
    prod_id = prod.json()["id"]

    # Two UNIQUE cloth material SKUs for the SAME Product + Model + Color in DIFFERENT roll widths (260 vs 300)
    sku_260 = client.post(
        "/api/v1/catalog/materials",
        json={
            "internal_code": "TL-SH-WDL-KAK-260",
            "name": "Tela Sheer Woodline Kakhy 2.60m",
            "material_type": "FABRIC",
            "fabric_category_id": cats[0]["id"],
            "product_id": prod_id,
            "roll_width_cm": 260,
            "product_type": "SHEER",
            "model": "WOODLINE",
            "color_variant": "KAKHY",
            "base_unit_of_measure": "m",
            "roll_widths_cm": [260],
        },
    ).json()
    sku_300 = client.post(
        "/api/v1/catalog/materials",
        json={
            "internal_code": "TL-SH-WDL-KAK-300",
            "name": "Tela Sheer Woodline Kakhy 3.00m",
            "material_type": "FABRIC",
            "fabric_category_id": cats[0]["id"],
            "product_id": prod_id,
            "roll_width_cm": 300,
            "product_type": "SHEER",
            "model": "WOODLINE",
            "color_variant": "KAKHY",
            "base_unit_of_measure": "m",
            "roll_widths_cm": [300],
        },
    ).json()

    # EC-33: 260cm SKU is stale (>6m) at $105; 300cm SKU was purchased 10 days ago at $135
    _buy(client, sku_260["id"], 105.0, days_ago=250, supplier="Old")
    _buy(client, sku_300["id"], 135.0, days_ago=10, supplier="New")

    # EC-32 case 1: 220cm window (+20cm = 240cm <= 260cm) -> auto-resolves TL-SH-WDL-KAK-260 (1 lienzo)
    c1 = client.post(
        "/api/v1/quotes/calculate",
        json={
            "client_name_snapshot": "Cliente 220",
            "blinds": [
                {
                    "product_id": prod_id,
                    "model": "WOODLINE",
                    "color_variant": "KAKHY",
                    "width_cm": 220,
                    "height_cm": 180,
                }
            ],
        },
    )
    assert c1.status_code == 200, c1.text
    b1 = c1.json()["blinds"][0]
    assert b1["internal_code_snapshot"] == "TL-SH-WDL-KAK-260"
    assert b1["product_code_snapshot"] == "SENT02"
    assert b1["stale_price_warning"] is True
    assert any("TL-SH-WDL-KAK-300" in w for w in b1["warnings"])

    # EC-32 case 2: 270cm window (+20cm = 290cm > 260cm, <= 300cm) -> auto-resolves TL-SH-WDL-KAK-300 (1 lienzo!)
    c2 = client.post(
        "/api/v1/quotes/calculate",
        json={
            "client_name_snapshot": "Cliente 270",
            "blinds": [
                {
                    "product_id": prod_id,
                    "model": "WOODLINE",
                    "color_variant": "KAKHY",
                    "width_cm": 270,
                    "height_cm": 180,
                }
            ],
        },
    )
    assert c2.status_code == 200, c2.text
    b2 = c2.json()["blinds"][0]
    assert b2["internal_code_snapshot"] == "TL-SH-WDL-KAK-300"
    assert b2["product_code_snapshot"] == "SENT02"
    assert b2["applied_lienzos"] == 1
    assert b2["stale_price_warning"] is False

    # Modo Rápido by product_id (zero client details!)
    qq = client.post(
        "/api/v1/quick-quote/estimate",
        json={"approx_width_cm": 200, "approx_height_cm": 180, "product_id": prod_id},
    )
    assert qq.status_code == 200, qq.text
    assert qq.json()["evaluated_fabrics_count"] == 2

