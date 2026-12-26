"""Deterministic fabric layout, clearance validation, rotation, lienzos, and multi-blind optimization."""

from dataclasses import dataclass, field
from decimal import Decimal, ROUND_HALF_UP
import math
from typing import Any
import uuid

from api.core.errors import AppError
from api.models.catalog import Material
from api.models.core import BusinessSettings
from api.schemas.quoter import ClearanceOverrideIn


@dataclass
class BlindLayoutResult:
    material_id: uuid.UUID | None
    width_cm: Decimal
    height_cm: Decimal
    clearance_top_cm: Decimal
    clearance_bottom_cm: Decimal
    clearance_left_cm: Decimal
    clearance_right_cm: Decimal
    clearance_overrides: list[dict[str, Any]]
    tube_allowance_cm: Decimal
    effective_width_cm: Decimal
    effective_drop_cm: Decimal
    selected_roll_width_cm: Decimal
    is_rotated: bool
    calculated_lienzos: int
    applied_lienzos: int
    lienzo_override_reason: str | None
    fabric_linear_meters: Decimal
    warnings: list[str] = field(default_factory=list)
    override_events: list[dict[str, str]] = field(default_factory=list)


def validate_and_resolve_clearances(
    top: Decimal | None,
    bottom: Decimal | None,
    left: Decimal | None,
    right: Decimal | None,
    overrides: list[ClearanceOverrideIn],
    settings: BusinessSettings,
) -> tuple[Decimal, Decimal, Decimal, Decimal, list[dict[str, Any]], list[dict[str, str]]]:
    """Enforce Rule 3: default +10 cm all 4 sides; any side < default requires explicit override reason."""
    defaults = {
        "top": Decimal(settings.default_clearance_top_cm),
        "bottom": Decimal(settings.default_clearance_bottom_cm),
        "left": Decimal(settings.default_clearance_left_cm),
        "right": Decimal(settings.default_clearance_right_cm),
    }
    applied = {
        "top": Decimal(top) if top is not None else defaults["top"],
        "bottom": Decimal(bottom) if bottom is not None else defaults["bottom"],
        "left": Decimal(left) if left is not None else defaults["left"],
        "right": Decimal(right) if right is not None else defaults["right"],
    }
    override_by_side = {o.side: o for o in overrides}
    recorded_overrides: list[dict[str, Any]] = []
    audit_events: list[dict[str, str]] = []

    side_labels = {"top": "superior", "bottom": "inferior", "left": "izquierdo", "right": "derecho"}
    for side, val in applied.items():
        default_val = defaults[side]
        if val < default_val:
            ov = override_by_side.get(side)
            if ov is None or len(ov.reason.strip()) < 3:
                raise AppError(
                    code="CLEARANCE_REASON_REQUIRED",
                    message=(
                        f"La holgura {side_labels[side]} ({val} cm) es menor al estándar ({default_val} cm). "
                        "Debes registrar el lado, los centímetros restantes y el motivo de la restricción."
                    ),
                    status_code=422,
                    details={"side": side, "applied_cm": str(val), "default_cm": str(default_val)},
                )
            recorded_overrides.append(
                {"side": side, "applied_cm": str(val), "default_cm": str(default_val), "reason": ov.reason.strip()}
            )
            audit_events.append(
                {
                    "field_name": f"clearance_{side}_cm",
                    "calculated_value": str(default_val),
                    "overridden_value": str(val),
                    "reason": ov.reason.strip(),
                }
            )
        elif val > default_val:
            ov = override_by_side.get(side)
            reason = ov.reason.strip() if ov else f"Holgura {side_labels[side]} ampliada manualmente"
            recorded_overrides.append(
                {"side": side, "applied_cm": str(val), "default_cm": str(default_val), "reason": reason}
            )
            audit_events.append(
                {
                    "field_name": f"clearance_{side}_cm",
                    "calculated_value": str(default_val),
                    "overridden_value": str(val),
                    "reason": reason,
                }
            )

    return (
        applied["top"],
        applied["bottom"],
        applied["left"],
        applied["right"],
        recorded_overrides,
        audit_events,
    )


def evaluate_single_blind_layout(
    material: Material,
    roll_widths_cm: list[Decimal],
    width_cm: Decimal,
    height_cm: Decimal,
    top: Decimal | None,
    bottom: Decimal | None,
    left: Decimal | None,
    right: Decimal | None,
    clearance_overrides: list[ClearanceOverrideIn],
    manual_lienzos: int | None,
    lienzo_override_reason: str | None,
    settings: BusinessSettings,
    allow_rotation: bool = True,
) -> BlindLayoutResult:
    """Evaluate clearances, +30 cm tube rule, material limits, extensible roll widths, rotation, and lienzos."""
    c_top, c_bottom, c_left, c_right, rec_ov, audit_events = validate_and_resolve_clearances(
        top, bottom, left, right, clearance_overrides, settings
    )
    tube = Decimal(settings.tube_allowance_cm)
    eff_width = width_cm + c_left + c_right
    eff_drop = height_cm + c_top + c_bottom + tube

    warnings: list[str] = []
    if material.max_width_cm is not None and eff_width > Decimal(material.max_width_cm):
        warnings.append(
            f"El ancho efectivo ({eff_width} cm) excede el límite físico de la tela ({material.max_width_cm} cm)."
        )
    if material.max_height_cm is not None and eff_drop > Decimal(material.max_height_cm):
        warnings.append(
            f"El alto efectivo ({eff_drop} cm) excede el límite físico de la tela ({material.max_height_cm} cm)."
        )
    eff_area = (eff_width * eff_drop) / Decimal("10000")
    if material.max_area_m2 is not None and eff_area > Decimal(material.max_area_m2):
        warnings.append(
            f"El área efectiva ({eff_area.quantize(Decimal('0.01'))} m²) excede el máximo recomendado ({material.max_area_m2} m²)."
        )

    active_widths = sorted(w for w in roll_widths_cm if w > 0)
    if not active_widths:
        # Fallback for N/A-roll items (e.g. traditional curtains) using effective width as nominal panel width
        active_widths = [eff_width]

    best: tuple[Decimal, int, Decimal, bool] | None = None
    # Tuple: (fabric_linear_meters, lienzos, roll_width_cm, is_rotated)
    for w in active_widths:
        # Rule 5: Vertical rotation ONLY allowed if allow_rotation AND is_rotatable AND roll_width >= effective_drop_cm
        if allow_rotation and material.is_rotatable and w >= eff_drop:
            rot_meters = (eff_width / Decimal("100")).quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)
            cand = (rot_meters, 1, w, True)
            if best is None or (cand[0], cand[1], cand[2]) < (best[0], best[1], best[2]):
                best = cand

        # Standard vertical candidate: whole lienzos billed (waste absorbed)
        lienzos = max(1, math.ceil(eff_width / w))
        std_meters = ((Decimal(lienzos) * eff_drop) / Decimal("100")).quantize(
            Decimal("0.0001"), rounding=ROUND_HALF_UP
        )
        cand_std = (std_meters, lienzos, w, False)
        if best is None or (cand_std[0], cand_std[1], cand_std[2]) < (best[0], best[1], best[2]):
            best = cand_std

    assert best is not None
    calc_meters, calc_lienzos, chosen_roll, is_rotated = best

    if calc_lienzos > 1 and not any("excede" in msg for msg in warnings):
        warnings.append(
            f"El ancho efectivo ({eff_width} cm) supera el ancho de rollo ({chosen_roll} cm); se cotizan {calc_lienzos} lienzos completos."
        )

    applied_lienzos = calc_lienzos
    final_meters = calc_meters
    if manual_lienzos is not None and manual_lienzos != calc_lienzos:
        reason = (lienzo_override_reason or "Ajuste manual de lienzos").strip()
        applied_lienzos = manual_lienzos
        is_rotated = False
        final_meters = ((Decimal(applied_lienzos) * eff_drop) / Decimal("100")).quantize(
            Decimal("0.0001"), rounding=ROUND_HALF_UP
        )
        audit_events.append(
            {
                "field_name": "applied_lienzos",
                "calculated_value": str(calc_lienzos),
                "overridden_value": str(applied_lienzos),
                "reason": reason,
            }
        )

    return BlindLayoutResult(
        material_id=material.id,
        width_cm=width_cm,
        height_cm=height_cm,
        clearance_top_cm=c_top,
        clearance_bottom_cm=c_bottom,
        clearance_left_cm=c_left,
        clearance_right_cm=c_right,
        clearance_overrides=rec_ov,
        tube_allowance_cm=tube,
        effective_width_cm=eff_width,
        effective_drop_cm=eff_drop,
        selected_roll_width_cm=chosen_roll,
        is_rotated=is_rotated,
        calculated_lienzos=calc_lienzos,
        applied_lienzos=applied_lienzos,
        lienzo_override_reason=lienzo_override_reason if applied_lienzos != calc_lienzos else None,
        fabric_linear_meters=final_meters,
        warnings=warnings,
        override_events=audit_events,
    )


def evaluate_no_fabric_layout(
    width_cm: Decimal,
    height_cm: Decimal,
    top: Decimal | None,
    bottom: Decimal | None,
    left: Decimal | None,
    right: Decimal | None,
    clearance_overrides: list[ClearanceOverrideIn],
    manual_lienzos: int | None,
    lienzo_override_reason: str | None,
    settings: BusinessSettings,
) -> BlindLayoutResult:
    """Layout helper for insumo-only repairs (include_fabric=False); supports optional 0×0 dimensions."""
    tube = Decimal(settings.tube_allowance_cm)
    has_dimensions = width_cm > 0 or height_cm > 0
    if has_dimensions:
        c_top, c_bottom, c_left, c_right, rec_ov, audit_events = validate_and_resolve_clearances(
            top, bottom, left, right, clearance_overrides, settings
        )
        eff_width = width_cm + c_left + c_right if width_cm > 0 else Decimal("0")
        eff_drop = height_cm + c_top + c_bottom + tube if height_cm > 0 else Decimal("0")
    else:
        c_top = Decimal(settings.default_clearance_top_cm)
        c_bottom = Decimal(settings.default_clearance_bottom_cm)
        c_left = Decimal(settings.default_clearance_left_cm)
        c_right = Decimal(settings.default_clearance_right_cm)
        rec_ov = []
        audit_events = []
        eff_width = Decimal("0")
        eff_drop = Decimal("0")
    applied_lienzos = manual_lienzos if manual_lienzos is not None and manual_lienzos >= 1 else 1
    return BlindLayoutResult(
        material_id=None,
        width_cm=width_cm,
        height_cm=height_cm,
        clearance_top_cm=c_top,
        clearance_bottom_cm=c_bottom,
        clearance_left_cm=c_left,
        clearance_right_cm=c_right,
        clearance_overrides=rec_ov,
        tube_allowance_cm=tube,
        effective_width_cm=eff_width,
        effective_drop_cm=eff_drop,
        selected_roll_width_cm=Decimal("0"),
        is_rotated=False,
        calculated_lienzos=1,
        applied_lienzos=applied_lienzos,
        lienzo_override_reason=lienzo_override_reason if applied_lienzos != 1 else None,
        fabric_linear_meters=Decimal("0"),
        warnings=[],
        override_events=audit_events,
    )


def optimize_multi_blind_layouts(
    layouts: list[BlindLayoutResult],
    roll_widths_by_material: dict[uuid.UUID, list[Decimal]],
) -> tuple[list[Decimal], dict[str, Any]]:
    """Rule 6: Evaluate strip-sharing packing for multiple blinds sharing the same fabric & roll width."""
    adjusted_meters = [lay.fabric_linear_meters for lay in layouts]
    report: dict[str, Any] = {"groups": []}

    indices_by_mat: dict[uuid.UUID, list[int]] = {}
    for idx, lay in enumerate(layouts):
        if lay.material_id is None:
            continue
        indices_by_mat.setdefault(lay.material_id, []).append(idx)

    for mat_id, idxs in indices_by_mat.items():
        if len(idxs) < 2:
            continue
        # Only pack non-overridden single-lienzo blinds alongside each other
        packable = [i for i in idxs if layouts[i].lienzo_override_reason is None and layouts[i].applied_lienzos == 1]
        if len(packable) < 2:
            continue

        baseline = sum((layouts[i].fabric_linear_meters for i in packable), Decimal("0"))
        widths = sorted(w for w in roll_widths_by_material.get(mat_id, []) if w > 0)
        best_total = baseline
        best_roll: Decimal | None = None
        best_strips: list[list[int]] = []

        for roll_w in widths:
            if any(layouts[i].effective_width_cm > roll_w for i in packable):
                continue
            # First-Fit Decreasing by effective_width_cm
            ordered = sorted(packable, key=lambda i: layouts[i].effective_width_cm, reverse=True)
            strips: list[list[int]] = []
            strip_used: list[Decimal] = []
            for b_idx in ordered:
                bw = layouts[b_idx].effective_width_cm
                placed = False
                for s_i, used in enumerate(strip_used):
                    if used + bw <= roll_w:
                        strips[s_i].append(b_idx)
                        strip_used[s_i] = used + bw
                        placed = True
                        break
                if not placed:
                    strips.append([b_idx])
                    strip_used.append(bw)

            candidate_total = sum(
                (max(layouts[i].effective_drop_cm for i in strip) / Decimal("100") for strip in strips),
                Decimal("0"),
            ).quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)

            if candidate_total < best_total:
                best_total = candidate_total
                best_roll = roll_w
                best_strips = strips

        if best_roll is not None and best_total < baseline:
            # Allocate shared strip meters proportionally by each blind's effective width inside each strip
            for strip in best_strips:
                strip_drop_m = max(layouts[i].effective_drop_cm for i in strip) / Decimal("100")
                sum_w = sum((layouts[i].effective_width_cm for i in strip), Decimal("0"))
                for b_idx in strip:
                    share = (strip_drop_m * (layouts[b_idx].effective_width_cm / sum_w)).quantize(
                        Decimal("0.0001"), rounding=ROUND_HALF_UP
                    )
                    adjusted_meters[b_idx] = share
            report["groups"].append(
                {
                    "material_id": str(mat_id),
                    "roll_width_cm": str(best_roll),
                    "baseline_meters": str(baseline),
                    "optimized_meters": str(best_total),
                    "savings_meters": str((baseline - best_total).quantize(Decimal("0.0001"))),
                    "strips": [[i for i in s] for s in best_strips],
                }
            )

    return adjusted_meters, report
