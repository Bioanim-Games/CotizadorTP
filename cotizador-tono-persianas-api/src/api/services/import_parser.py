"""Excel (.xlsx) and CSV parser + downloadable Spanish template generator."""

import csv
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
import io
import re
from typing import Any

from openpyxl import Workbook, load_workbook

from api.core.errors import AppError

CATALOG_HEADERS = [
    "codigo",
    "nombre",
    "tipo_material",
    "categoria_codigo",
    "tipo_producto",
    "modelo",
    "color_variante",
    "proveedor",
    "unidad_compra",
    "rendimiento_empaque",
    "unidad_base",
    "es_rotable",
    "ancho_rollo_cm",
    "ancho_max_cm",
    "alto_max_cm",
    "area_max_m2",
    "stock_minimo",
    "notas",
]

PURCHASE_HEADERS = [
    "codigo",
    "modelo",
    "color_variante",
    "proveedor",
    "cantidad",
    "precio_sin_iva",
    "precio_con_iva",
    "moneda",
    "fecha_compra",
    "factura_ref",
    "notas",
]

SETTINGS_HEADERS = ["parametro", "valor"]


def build_spanish_template_xlsx() -> bytes:
    """Generate a clean multi-sheet Spanish Excel template for Safe Mass Uploader."""
    wb = Workbook()

    ws_cat = wb.active
    ws_cat.title = "Catalogo_Materiales"
    ws_cat.append(CATALOG_HEADERS)
    ws_cat.append(
        [
            "SENT02",
            "SHEER WOODEN OXFORD",
            "FABRIC",
            "SHEER",
            "SHEER",
            "WOODEN",
            "OXFORD",
            "Blind's De México",
            "m",
            1,
            "m",
            "NO",
            300,
            280,
            320,
            "",
            0,
            "Ejemplo de tela Sheer",
        ]
    )
    ws_cat.append(
        [
            "TUB-ENR58-MAX",
            "TRAMO TUBO ENROLLABLE 5.8 MTS",
            "HARDWARE",
            "",
            "HERRAJE",
            "",
            "",
            "Maxima Distribuidora",
            "PIEZA",
            5.8,
            "m",
            "NO",
            "",
            "",
            "",
            "",
            5,
            "Ejemplo de insumo por tramo con código descriptivo y proveedor",
        ]
    )

    ws_pur = wb.create_sheet("Historial_Compras")
    ws_pur.append(PURCHASE_HEADERS)
    ws_pur.append(
        [
            "SENT02",
            "WOODEN",
            "OXFORD",
            "Proveedor Ejemplo",
            30,
            320.00,
            371.20,
            "MXN",
            "2026-12-01",
            "FAC-001",
            "Compra de ejemplo",
        ]
    )

    ws_cfg = wb.create_sheet("Reglas_Parametros")
    ws_cfg.append(SETTINGS_HEADERS)
    ws_cfg.append(["default_markup_multiplier", "2.45"])
    ws_cfg.append(["default_tax_rate", "0.16"])
    ws_cfg.append(["default_tax_label", "IVA"])
    ws_cfg.append(["default_currency_code", "MXN"])

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _norm_header(val: Any) -> str:
    text = str(val or "").strip().lower()
    replacements = {"á": "a", "é": "e", "í": "i", "ó": "o", "ú": "u", "ñ": "n", " ": "_", "/": "_"}
    for src, dst in replacements.items():
        text = text.replace(src, dst)
    while "__" in text:
        text = text.replace("__", "_")
    return text.strip("_")


def parse_bool_es(val: Any) -> bool:
    return str(val or "").strip().upper() in {"SI", "SÍ", "TRUE", "1", "YES", "Y"}


def parse_decimal_opt(val: Any) -> Decimal | None:
    if val is None:
        return None
    raw = str(val).strip().replace("$", "").replace(",", "")
    if not raw or raw.upper() in {"N/A", "NA", "NONE", "-"}:
        return None
    try:
        return Decimal(raw)
    except InvalidOperation:
        return None


def parse_date_utc(val: Any) -> datetime | None:
    if isinstance(val, datetime):
        return val.replace(tzinfo=timezone.utc) if val.tzinfo is None else val.astimezone(timezone.utc)
    if isinstance(val, (int, float)) and val > 20000:
        return (datetime(1899, 12, 30) + timedelta(days=float(val))).replace(tzinfo=timezone.utc)
    raw = str(val or "").strip()
    if not raw:
        return None
    try:
        serial = float(raw)
        if serial > 20000:
            return (datetime(1899, 12, 30) + timedelta(days=serial)).replace(tzinfo=timezone.utc)
    except ValueError:
        pass
    for fmt in ("%Y-%m-%d", "%Y-%m-%d %H:%M:%S", "%d/%m/%Y", "%Y-%m-%dT%H:%M:%S"):
        try:
            return datetime.strptime(raw[:19], fmt).replace(tzinfo=timezone.utc)
        except ValueError:
            continue
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)
    except ValueError:
        return None


def extract_pack_yield_from_text(desc: str, base_col: str = "") -> tuple[Decimal, str]:
    """Auto-extract purchase pack yield from descriptions like '5.8 MTS', '50 MTS', '250 MTS', '(50 PZAS)'."""
    desc_u = (desc or "").upper()
    m_mts = re.search(r"(\d+(?:\.\d+)?)\s*MTS?", desc_u)
    if m_mts:
        return Decimal(m_mts.group(1)), "m"
    m_pzas = re.search(r"\((\d+)\s*PZAS?\)", desc_u)
    if m_pzas:
        return Decimal(m_pzas.group(1)), "pza"
    if "/ m" in (base_col or "").lower():
        return Decimal("1"), "m"
    if "/ jgo" in (base_col or "").lower():
        return Decimal("1"), "jgo"
    return Decimal("1"), "pza"


def parse_uploaded_spreadsheet(filename: str, content: bytes) -> dict[str, list[tuple[int, dict[str, Any]]]]:
    """Parse .xlsx or .csv into {sheet_name: [(row_number, normalized_dict), ...]}."""
    lower = filename.lower()
    if lower.endswith(".csv"):
        text = content.decode("utf-8-sig", errors="replace")
        reader = csv.reader(io.StringIO(text))
        rows = list(reader)
        if not rows:
            raise AppError("EMPTY_FILE", "El archivo CSV está vacío.", status_code=400)
        headers = [_norm_header(h) for h in rows[0]]
        parsed = [
            (idx + 2, {headers[i]: (row[i].strip() if i < len(row) else "") for i in range(len(headers))})
            for idx, row in enumerate(rows[1:])
            if any(str(c).strip() for c in row)
        ]
        sheet_key = "Historial_Compras" if "precio_sin_iva" in headers and "fecha_compra" in headers else "Catalogo_Materiales"
        return {sheet_key: parsed}

    if not lower.endswith(".xlsx"):
        raise AppError(
            code="UNSUPPORTED_FILE_TYPE",
            message="Formato no soportado. Sube un archivo Excel (.xlsx) o CSV (.csv).",
            status_code=400,
        )

    try:
        wb = load_workbook(io.BytesIO(content), data_only=True)
    except Exception as exc:
        raise AppError(
            code="INVALID_XLSX",
            message="No se pudo leer el archivo Excel (.xlsx). Verifica que no esté dañado.",
            status_code=400,
        ) from exc

    sheets: dict[str, list[tuple[int, dict[str, Any]]]] = {}
    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        raw_rows = list(ws.iter_rows(values_only=True))
        if not raw_rows:
            continue
        headers = [_norm_header(h) for h in raw_rows[0]]
        parsed_rows: list[tuple[int, dict[str, Any]]] = []
        for idx, row in enumerate(raw_rows[1:], start=2):
            if not any(cell is not None and str(cell).strip() != "" for cell in row):
                continue
            row_dict = {headers[i]: (row[i] if i < len(row) else None) for i in range(len(headers)) if headers[i]}
            parsed_rows.append((idx, row_dict))
        sheets[sheet_name] = parsed_rows
    return sheets
