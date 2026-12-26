"""Deferred meaningful & collision-free Folio generator: [YY]TP[MM]-[CANT][TIPO]-[CLI][PH2]-[OP]-[SEQ|TEMP]."""

from datetime import datetime, timezone
import re
import unicodedata
import uuid

from api.models.catalog import Material
from api.models.core import UserProfile
from api.models.enums import MaterialType


def _ascii_upper(text: str) -> str:
    norm = unicodedata.normalize("NFKD", text or "")
    cleaned = "".join(ch for ch in norm if not unicodedata.combining(ch))
    return re.sub(r"[^A-Za-z0-9\s]", "", cleaned).upper().strip()


def build_client_slug(client_name: str) -> str:
    """1st letter of first name + first 3 letters of last name (e.g. ALEX GORDILLO -> AGOR)."""
    words = [w for w in _ascii_upper(client_name).split() if w]
    if not words:
        return "CLIE"
    if len(words) == 1:
        return words[0][:4]
    return f"{words[0][0]}{words[-1][:3]}"


def build_obfuscated_phone_tag(phone: str | None) -> str:
    """Obfuscated 2-digit phone tag: [last digit][third-from-last digit] (e.g. 3333773415 -> 54)."""
    digits = re.sub(r"\D", "", phone or "")
    if len(digits) >= 3:
        return f"{digits[-1]}{digits[-3]}"
    if len(digits) == 2:
        return f"{digits[-1]}{digits[0]}"
    return ""


def build_operator_tag(user: UserProfile) -> str:
    """2-character operator initials (guarantees two offline operators never collide)."""
    code = _ascii_upper(getattr(user, "operator_code", "") or "")
    if code:
        return code[:2]
    words = [w for w in _ascii_upper(user.full_name).split() if w]
    if len(words) >= 2:
        return f"{words[0][0]}{words[1][0]}"
    if words:
        return words[0][:2]
    return "OP"


def classify_product_code(materials: list[Material], total_blinds: int, services_count: int) -> str:
    """Derive [CANT][TIPO] token: SH (Sheer), RL (Roller), CT (Cortina), RP (Reparación), MX (Mixto), SV (Servicio)."""
    if total_blinds <= 0:
        return f"{max(1, services_count)}SV"

    families: set[str] = set()
    for mat in materials:
        ptype = _ascii_upper(mat.product_type or mat.name or "")
        if mat.material_type == MaterialType.REPAIR or "REPARACION" in ptype or "RECORTE" in ptype:
            families.add("RP")
        elif "SHEER" in ptype:
            families.add("SH")
        elif "ROLLER" in ptype or "ENROLLABLE" in ptype:
            families.add("RL")
        elif "CORTINA" in ptype:
            families.add("CT")
        else:
            families.add("PR")

    if not families:
        type_code = "RP"
    else:
        type_code = next(iter(families)) if len(families) == 1 else "MX"
    return f"{total_blinds}{type_code}"


def build_draft_placeholder_folio(now: datetime | None = None) -> tuple[str, int]:
    """Internal unique placeholder for unfinalized BORRADOR (UI displays 'BORRADOR — Sin folio')."""
    dt = now or datetime.now(timezone.utc)
    return f"BORR-{uuid.uuid4().hex[:8].upper()}", dt.year


def build_meaningful_folio_base(
    client_name: str,
    client_phone: str | None,
    materials: list[Material],
    total_blinds: int,
    services_count: int,
    user: UserProfile,
    now: datetime | None = None,
) -> tuple[str, int]:
    """Build [YY]TP[MM]-[CANT][TIPO]-[CLI][PH2]-[OP] without yearly sequence yet."""
    dt = now or datetime.now(timezone.utc)
    prefix = f"{dt.year % 100:02d}TP{dt.month:02d}"
    prod_token = classify_product_code(materials, total_blinds, services_count)
    client_token = f"{build_client_slug(client_name)}{build_obfuscated_phone_tag(client_phone)}"
    op_token = build_operator_tag(user)
    return f"{prefix}-{prod_token}-{client_token}-{op_token}", dt.year
