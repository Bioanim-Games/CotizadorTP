"""Step 1 of Safe Mass Uploader: dry-run spreadsheet comparison against PostgreSQL (0 writes to catalog)."""

from decimal import Decimal
import hashlib
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from api.models.catalog import Material, PurchaseRecord
from api.models.core import UserProfile
from api.models.enums import MaterialType
from api.models.imports import ImportPreviewSession
from api.schemas.imports import (
    ImportChangeItem,
    ImportFieldDiff,
    ImportInvalidRow,
    ImportPreviewOut,
    ImportPreviewSummary,
)
from api.services.import_parser import (
    extract_pack_yield_from_text,
    parse_bool_es,
    parse_date_utc,
    parse_decimal_opt,
    parse_uploaded_spreadsheet,
)
from api.services.insumo_code_service import LEGACY_INS_PATTERN, build_readable_insumo_code
from api.services.pricing_service import compute_purchase_fingerprint

COMPARABLE_MATERIAL_FIELDS = [
    "name",
    "product_type",
    "pack_unit_of_measure",
    "pack_yield",
    "base_unit_of_measure",
    "is_rotatable",
    "max_width_cm",
    "max_height_cm",
    "max_area_m2",
    "min_stock_alert",
    "notes",
]


def mat_identity(code: str, model: str | None, color: str | None) -> tuple[str, str, str]:
    return (code.strip().upper(), (model or "").strip().upper(), (color or "").strip().upper())


def _normalize_material_row(row: dict[str, Any]) -> tuple[dict[str, Any] | None, str | None]:
    code = str(row.get("codigo") or row.get("codigo_insumo") or "").strip().upper()
    if not code:
        return None, "Falta la columna obligatoria 'codigo'."
    model = str(row.get("modelo") or "").strip() or None
    color = str(row.get("color_variante") or row.get("color___variante") or "").strip() or None
    product_type = str(row.get("tipo_producto") or "").strip() or None
    name = str(row.get("nombre") or row.get("descripcion___concepto") or "").strip()
    if not name:
        name = " ".join(p for p in [product_type, model, color] if p) or code

    raw_type = str(row.get("tipo_material") or "").strip().upper()
    if raw_type in {m.value for m in MaterialType}:
        mat_type = raw_type
    elif "codigo_insumo" in row:
        mat_type = MaterialType.HARDWARE.value
    else:
        mat_type = MaterialType.FABRIC.value

    supplier_name = str(row.get("proveedor") or "").strip() or None
    if mat_type in {MaterialType.HARDWARE.value, MaterialType.CONSUMABLE.value} and LEGACY_INS_PATTERN.match(code):
        code = build_readable_insumo_code(name=name, supplier_name=supplier_name, legacy_code=code)

    pack_yield = parse_decimal_opt(row.get("rendimiento_empaque"))
    inferred_base = str(row.get("unidad_base") or "").strip()
    if pack_yield is None:
        pack_yield, auto_base = extract_pack_yield_from_text(
            name, str(row.get("precio_por_metro_pza_base") or "")
        )
        if not inferred_base:
            inferred_base = "m" if mat_type == MaterialType.FABRIC.value else auto_base
    elif not inferred_base:
        inferred_base = "m"

    roll_width_cm = parse_decimal_opt(row.get("ancho_rollo_cm"))
    if roll_width_cm is None:
        roll_m = parse_decimal_opt(row.get("ancho_rollo_(m)"))
        if roll_m is not None:
            roll_width_cm = roll_m * Decimal("100")

    return {
        "internal_code": code,
        "name": name,
        "material_type": mat_type,
        "category_code": str(row.get("categoria_codigo") or product_type or "").strip().upper() or None,
        "product_type": product_type,
        "model": model,
        "color_variant": color,
        "supplier_name": supplier_name,
        "pack_unit_of_measure": str(row.get("unidad_compra") or row.get("unidad_de_medida") or "pza").strip(),
        "pack_yield": str(pack_yield),
        "base_unit_of_measure": inferred_base,
        "is_rotatable": parse_bool_es(row.get("es_rotable")),
        "roll_width_cm": str(roll_width_cm) if roll_width_cm is not None else None,
        "max_width_cm": str(v) if (v := parse_decimal_opt(row.get("ancho_max_cm"))) is not None else None,
        "max_height_cm": str(v) if (v := parse_decimal_opt(row.get("alto_max_cm"))) is not None else None,
        "max_area_m2": str(v) if (v := parse_decimal_opt(row.get("area_max_m2"))) is not None else None,
        "min_stock_alert": str(parse_decimal_opt(row.get("stock_minimo")) or Decimal("0")),
        "notes": str(row.get("notas") or row.get("observacion___aplicacion") or "").strip() or None,
    }, None


def _compare_material(existing: Material, incoming: dict[str, Any]) -> list[dict[str, str | None]]:
    diffs: list[dict[str, str | None]] = []
    for field in COMPARABLE_MATERIAL_FIELDS:
        old_val = getattr(existing, field)
        new_val = incoming.get(field)
        if isinstance(old_val, Decimal):
            old_str = f"{old_val.normalize()}"
            new_str = f"{Decimal(new_val).normalize()}" if new_val is not None else None
        elif isinstance(old_val, bool):
            old_str = "SI" if old_val else "NO"
            new_str = "SI" if bool(new_val) else "NO"
        else:
            old_str = str(old_val) if old_val is not None else None
            new_str = str(new_val) if new_val is not None else None
        if old_str != new_str:
            diffs.append({"field": field, "old_value": old_str, "new_value": new_str})
    return diffs


def preview_spreadsheet_import(
    db: Session, filename: str, content: bytes, user: UserProfile
) -> ImportPreviewOut:
    """Dry-run compare uploaded spreadsheet against PostgreSQL without mutating domain tables."""
    sheets = parse_uploaded_spreadsheet(filename, content)
    file_sha = hashlib.sha256(content).hexdigest()

    existing_materials = list(db.scalars(select(Material)).all())
    mat_by_identity = {mat_identity(m.internal_code, m.model, m.color_variant): m for m in existing_materials}
    mat_by_code: dict[str, Material] = {}
    for m in existing_materials:
        mat_by_code.setdefault(m.internal_code.upper(), m)
    existing_fingerprints = set(
        db.scalars(select(PurchaseRecord.row_fingerprint).where(PurchaseRecord.row_fingerprint.is_not(None))).all()
    )

    new_rows: list[dict[str, Any]] = []
    append_purchase_rows: list[dict[str, Any]] = []
    changed_rows: list[dict[str, Any]] = []
    invalid_rows: list[dict[str, Any]] = []
    unchanged_count = 0
    staged_new_identities: dict[tuple[str, str, str], dict[str, Any]] = {}

    for sheet_name, rows in sheets.items():
        s_lower = sheet_name.lower()
        is_purchase_sheet = "compra" in s_lower or "purchase" in s_lower
        is_catalog_sheet = any(k in s_lower for k in ("catalogo", "tela", "insumo", "material"))

        if is_catalog_sheet:
            for row_num, raw in rows:
                norm, err = _normalize_material_row(raw)
                if err or norm is None:
                    invalid_rows.append({"sheet": sheet_name, "row_number": row_num, "reason": err or "Fila inválida"})
                    continue
                raw_code_orig = str(raw.get("codigo") or raw.get("codigo_insumo") or "").strip().upper()
                ident = mat_identity(norm["internal_code"], norm["model"], norm["color_variant"])
                existing = mat_by_identity.get(ident)
                if existing is None:
                    if ident not in staged_new_identities:
                        staged_new_identities[ident] = norm
                        if raw_code_orig and raw_code_orig != norm["internal_code"]:
                            staged_new_identities[mat_identity(raw_code_orig, norm["model"], norm["color_variant"])] = norm
                        new_rows.append({"sheet": sheet_name, "row_number": row_num, "data": norm})
                else:
                    diffs = _compare_material(existing, norm)
                    if diffs:
                        changed_rows.append(
                            {
                                "change_id": f"chg-{len(changed_rows) + 1}",
                                "sheet": sheet_name,
                                "row_number": row_num,
                                "material_id": str(existing.id),
                                "internal_code": existing.internal_code,
                                "record_label": f"{existing.internal_code} — {existing.name}",
                                "diffs": diffs,
                                "incoming": norm,
                            }
                        )
                    else:
                        unchanged_count += 1

        elif is_purchase_sheet:
            for row_num, raw in rows:
                code = str(raw.get("codigo") or raw.get("codigo_material") or "").strip().upper()
                model = str(raw.get("modelo") or "").strip() or None
                color = str(raw.get("color_variante") or "").strip() or None
                desc_note = str(raw.get("descripcion_insumo_tela") or raw.get("notas") or "").strip() or None
                price = parse_decimal_opt(
                    raw.get("precio_sin_iva") if raw.get("precio_sin_iva") is not None else raw.get("precio_unitario_sin_iva_mxn")
                )
                price_con = parse_decimal_opt(
                    raw.get("precio_con_iva") if raw.get("precio_con_iva") is not None else raw.get("precio_con_iva_mxn")
                )
                qty = parse_decimal_opt(raw.get("cantidad")) or Decimal("1")
                purchased_at = parse_date_utc(raw.get("fecha_compra") or raw.get("fecha"))
                supplier = str(raw.get("proveedor") or "Importación Excel").strip()
                inv_ref = str(raw.get("factura_ref") or raw.get("folio_origen_proveedor") or "").strip() or None
                if not code or price is None or purchased_at is None:
                    invalid_rows.append(
                        {
                            "sheet": sheet_name,
                            "row_number": row_num,
                            "reason": "Compra incompleta: requiere código, precio sin IVA y fecha de compra.",
                        }
                    )
                    continue
                ident = mat_identity(code, model, color)
                existing_mat = mat_by_identity.get(ident) or mat_by_code.get(code)
                if existing_mat is None and ident not in staged_new_identities and not any(
                    k[0] == code for k in staged_new_identities
                ):
                    invalid_rows.append(
                        {
                            "sheet": sheet_name,
                            "row_number": row_num,
                            "reason": f"El código '{code}' no existe en el catálogo ni en la hoja de catálogo.",
                        }
                    )
                    continue
                fp = (
                    compute_purchase_fingerprint(
                        existing_mat.id, purchased_at, price, qty, supplier, f"{inv_ref or ''}|{desc_note or ''}"
                    )
                    if existing_mat is not None
                    else None
                )
                if fp and fp in existing_fingerprints:
                    unchanged_count += 1
                    continue
                append_purchase_rows.append(
                    {
                        "sheet": sheet_name,
                        "row_number": row_num,
                        "material_id": str(existing_mat.id) if existing_mat else None,
                        "identity": list(ident),
                        "internal_code": code,
                        "supplier_name": supplier,
                        "quantity": str(qty),
                        "unit_price_sin_iva": str(price),
                        "unit_price_con_iva": str(price_con) if price_con is not None else None,
                        "currency_code": str(raw.get("moneda") or "MXN").strip().upper()[:3],
                        "purchased_at": purchased_at.isoformat(),
                        "invoice_ref": inv_ref,
                        "notes": desc_note,
                    }
                )

    summary = ImportPreviewSummary(
        new_catalog_count=len(new_rows),
        append_purchases_count=len(append_purchase_rows),
        changed_records_count=len(changed_rows),
        unchanged_count=unchanged_count,
        invalid_count=len(invalid_rows),
    )

    session = ImportPreviewSession(
        filename=filename,
        file_sha256=file_sha,
        summary=summary.model_dump(),
        new_rows=new_rows,
        append_purchase_rows=append_purchase_rows,
        changed_rows=changed_rows,
        invalid_rows=invalid_rows,
        created_by=user.id,
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    # Detect duplicate internal_code rows with conflicting roll widths (size matters in code!)
    widths_by_code: dict[str, set[str]] = {}
    for row_item in new_rows:
        d = row_item["data"]
        if d.get("roll_width_cm"):
            widths_by_code.setdefault(d["internal_code"], set()).add(d["roll_width_cm"])
    mismatched_codes = [c for c, ws in widths_by_code.items() if len(ws) > 1]

    warnings_parts: list[str] = []
    if changed_rows:
        warnings_parts.append(
            f"Se encontraron {len(changed_rows)} cambio(s) en registros existentes. "
            "Por seguridad solo se agregarán nuevos registros a menos que revises y confirmes la actualización permanente."
        )
    if mismatched_codes:
        warnings_parts.append(
            f"Códigos repetidos con distinto ancho de rollo detectados ({', '.join(sorted(mismatched_codes))}). "
            "Se recomienda distinguir la medida en el código (ej. SENT02-260 vs SENT02-300)."
        )
    warning = " ".join(warnings_parts) if warnings_parts else None

    return ImportPreviewOut(
        preview_session_id=session.id,
        filename=filename,
        summary=summary,
        changes=[
            ImportChangeItem(
                change_id=c["change_id"],
                sheet=c["sheet"],
                row_number=c["row_number"],
                internal_code=c["internal_code"],
                record_label=c["record_label"],
                diffs=[ImportFieldDiff(**d) for d in c["diffs"]],
            )
            for c in changed_rows
        ],
        invalid_rows=[ImportInvalidRow(**r) for r in invalid_rows],
        warning_message=warning,
    )
