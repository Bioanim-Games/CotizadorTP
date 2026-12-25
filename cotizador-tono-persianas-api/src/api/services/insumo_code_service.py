"""Deterministic [TIPO]-[DESC]-[PROV] code generator and legacy INS01..37 migrator."""

import re
import unicodedata
from typing import Any

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from api.models.catalog import Material, PurchaseRecord
from api.models.enums import MaterialType

LEGACY_INS_PATTERN = re.compile(r"^INS\d+$", re.IGNORECASE)

EXACT_LEGACY_MAP: dict[str, str] = {
    "INS01": "TUB-ENR58",
    "INS02": "TUB-SHEER58",
    "INS03": "TUB-RAN610",
    "INS04": "TUB-MTR45",
    "INS05": "COF-NEW58",
    "INS06": "COF-FAC58",
    "INS07": "FAC-CERIVO",
    "INS08": "FAC-CERPLA",
    "INS09": "FAC-CERBLA",
    "INS10": "FAC-CERCAF",
    "INS11": "CTP-CER58",
    "INS12": "CTP-RED58",
    "INS13": "CTP-PLU58",
    "INS14": "CNT-DOBPEQ",
    "INS15": "CNT-DOBGRA",
    "INS16": "FLJ-11MM",
    "INS17": "GRP-STD",
    "INS18": "PEL-STD",
    "INS19": "BRK-NEW",
    "INS20": "BRK-FAC",
    "INS21": "BRK-DOBGRA",
    "INS22": "BRK-FAC50",
    "INS23": "TAQ-PIJA",
    "INS24": "CLU-SHEER",
    "INS25": "CLU-38A",
    "INS26": "CLU-R16",
    "INS27": "CLU-R18BLA",
    "INS28": "PND-OVAL",
    "INS29": "TOP-CAD",
    "INS30": "CON-CAD",
    "INS31": "TAP-COFNEW",
    "INS32": "TAP-COFFAC",
    "INS33": "TAP-CER",
    "INS34": "TAP-RED",
    "INS35": "TAP-PLU",
    "INS36": "TOR-STD",
    "INS37": "CAD-PLA250",
}

_STOP_WORDS = {
    "DE", "DEL", "LA", "EL", "LOS", "LAS", "PARA", "CON", "Y", "O",
    "TRAMO", "PERFIL", "KIT", "CARRETE", "BOLSA", "MTS", "MT", "M", "PZAS", "PZA",
}

_TYPE_KEYWORDS: list[tuple[str, str]] = [
    ("TUBO", "TUB"),
    ("COFRE", "COF"),
    ("FACIA", "FAC"),
    ("CONTRAPESO", "CTP"),
    ("CINTA", "CNT"),
    ("FLEJE", "FLJ"),
    ("GRAPA", "GRP"),
    ("PELICULA", "PEL"),
    ("BRACKET", "BRK"),
    ("TAQUETE", "TAQ"),
    ("CLUTCH", "CLU"),
    ("PENDULO", "PND"),
    ("TOPE", "TOP"),
    ("CONECTOR", "CON"),
    ("TAPA", "TAP"),
    ("TORNILLO", "TOR"),
    ("CADENA", "CAD"),
]


def _ascii_upper(value: str) -> str:
    decomposed = unicodedata.normalize("NFD", value or "")
    stripped = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    return stripped.upper().strip()


def supplier_tag(supplier_name: str | None) -> str:
    clean = _ascii_upper(supplier_name or "")
    if not clean:
        return "GEN"
    if "MAXIMA" in clean:
        return "MAX"
    if "BLIND" in clean and "MEX" in clean:
        return "BDM"
    alnum = re.sub(r"[^A-Z0-9]", "", clean)
    return (alnum[:3] or "GEN").ljust(3, "X")[:3]


def build_readable_insumo_code(
    name: str,
    supplier_name: str | None = None,
    legacy_code: str | None = None,
    existing_codes: set[str] | None = None,
) -> str:
    """Build deterministic [TIPO]-[DESC]-[PROV] code (max 32 chars, unique against existing_codes)."""
    prov = supplier_tag(supplier_name)
    leg_upper = (legacy_code or "").strip().upper()
    if leg_upper in EXACT_LEGACY_MAP:
        base = f"{EXACT_LEGACY_MAP[leg_upper]}-{prov}"
    else:
        norm = _ascii_upper(name)
        norm_no_parens = re.sub(r"\([^)]*\)", " ", norm)
        tokens = [t for t in re.findall(r"[A-Z0-9]+", norm_no_parens) if t]

        tipo = "ACC"
        for kw, code in _TYPE_KEYWORDS:
            if kw in norm_no_parens:
                tipo = code
                break

        desc_parts: list[str] = []
        for tok in tokens:
            if tok in _STOP_WORDS:
                continue
            if any(tok == kw for kw, code in _TYPE_KEYWORDS if code == tipo):
                continue
            desc_parts.append(tok[:4] if len(tok) > 4 and not tok.isdigit() else tok)
            if len("".join(desc_parts)) >= 8:
                break

        desc = "".join(desc_parts)[:10] or "STD"
        base = f"{tipo}-{desc}-{prov}"

    base = base[:28]
    if existing_codes is None or base not in existing_codes:
        return base
    suffix = 2
    while f"{base}-{suffix}" in existing_codes:
        suffix += 1
    return f"{base}-{suffix}"


def migrate_legacy_insumo_codes_in_session(db: Session) -> int:
    """Idempotently backfill supplier_name and rename legacy INS01..37 codes to [TIPO]-[DESC]-[PROV]."""
    materials = list(db.scalars(select(Material)).all())
    if not materials:
        return 0

    latest_supplier: dict[Any, str] = {}
    purchases = list(
        db.scalars(select(PurchaseRecord).order_by(PurchaseRecord.purchased_at.desc())).all()
    )
    for pr in purchases:
        if pr.material_id not in latest_supplier and (pr.supplier_name or "").strip():
            latest_supplier[pr.material_id] = pr.supplier_name.strip()

    existing_codes = {m.internal_code.upper() for m in materials}
    updated = 0

    for mat in materials:
        sup = mat.supplier_name or latest_supplier.get(mat.id)
        if sup and not mat.supplier_name:
            mat.supplier_name = sup

        if mat.material_type in {MaterialType.HARDWARE, MaterialType.CONSUMABLE} and LEGACY_INS_PATTERN.match(
            mat.internal_code.strip()
        ):
            old_code = mat.internal_code.strip().upper()
            existing_codes.discard(old_code)
            new_code = build_readable_insumo_code(
                name=mat.name,
                supplier_name=sup,
                legacy_code=old_code,
                existing_codes=existing_codes,
            )
            mat.internal_code = new_code
            existing_codes.add(new_code)
            for pr in purchases:
                if pr.material_id == mat.id:
                    pr.internal_code_snapshot = new_code
                    if not pr.item_description_snapshot:
                        pr.item_description_snapshot = mat.name
            updated += 1

    # Also ensure any remaining purchase records whose material was already migrated match current code/desc
    mat_by_id = {m.id: m for m in materials}
    synced_pr = False
    for pr in purchases:
        mat = mat_by_id.get(pr.material_id)
        if mat is not None:
            if pr.internal_code_snapshot != mat.internal_code and LEGACY_INS_PATTERN.match(
                pr.internal_code_snapshot.strip()
            ):
                pr.internal_code_snapshot = mat.internal_code
                synced_pr = True
            if not pr.item_description_snapshot:
                pr.item_description_snapshot = mat.name
                synced_pr = True

    if updated > 0 or synced_pr:
        db.commit()
    return updated


def migrate_legacy_insumo_codes_sql(conn: Any) -> int:
    """Raw SQLite/SQLAlchemy connection migration used during idempotent local DB bootstrap."""
    rows = conn.execute(
        text(
            """
            SELECT m.id, m.internal_code, m.name, m.material_type, m.supplier_name,
                   (SELECT p.supplier_name FROM purchase_records p
                    WHERE p.material_id = m.id
                    ORDER BY p.purchased_at DESC LIMIT 1) AS latest_sup
            FROM materials m
            """
        )
    ).fetchall()
    if not rows:
        return 0

    existing_codes = {str(r[1]).upper() for r in rows}
    updated = 0
    for mat_id, code, name, mat_type, sup_name, latest_sup in rows:
        effective_sup = (sup_name or latest_sup or "").strip() or None
        if effective_sup and not sup_name:
            conn.execute(
                text("UPDATE materials SET supplier_name = :sup WHERE id = :id"),
                {"sup": effective_sup, "id": mat_id},
            )
        code_str = str(code or "").strip().upper()
        if str(mat_type) in {"HARDWARE", "CONSUMABLE"} and LEGACY_INS_PATTERN.match(code_str):
            existing_codes.discard(code_str)
            new_code = build_readable_insumo_code(
                name=str(name or ""),
                supplier_name=effective_sup,
                legacy_code=code_str,
                existing_codes=existing_codes,
            )
            conn.execute(
                text("UPDATE materials SET internal_code = :code WHERE id = :id"),
                {"code": new_code, "id": mat_id},
            )
            conn.execute(
                text(
                    "UPDATE purchase_records SET internal_code_snapshot = :code, "
                    "item_description_snapshot = COALESCE(item_description_snapshot, :name) "
                    "WHERE material_id = :id"
                ),
                {"code": new_code, "name": str(name or ""), "id": mat_id},
            )
            existing_codes.add(new_code)
            updated += 1

    # Sync any already-migrated materials whose purchase_records still hold legacy INS snapshots or missing desc
    conn.execute(
        text(
            """
            UPDATE purchase_records
            SET internal_code_snapshot = (
                SELECT m.internal_code FROM materials m WHERE m.id = purchase_records.material_id
            ),
                item_description_snapshot = COALESCE(
                    item_description_snapshot,
                    (SELECT m.name FROM materials m WHERE m.id = purchase_records.material_id)
                )
            WHERE material_id IS NOT NULL
              AND (
                UPPER(internal_code_snapshot) LIKE 'INS%'
                OR item_description_snapshot IS NULL
              )
            """
        )
    )
    return updated
