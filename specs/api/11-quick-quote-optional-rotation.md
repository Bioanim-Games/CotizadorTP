# Specification: Quick Quote Optional Rotation Control (`allow_rotation` & `can_rotate`) (API)

## 1. Scope & Impact Summary
- **Target Subproject**: `cotizador-tono-persianas-api/`
- **Total Files Affected**: 4 files (1 new, 3 modified, 0 deleted), all strictly ≤ 400 lines.
- **Key Deliverables**:
  1. Add optional `allow_rotation: bool = True` to `evaluate_single_blind_layout()` and `QuickQuoteRequest` (100% backwards-compatible).
  2. Expose `can_rotate: bool = False` on `QuickQuoteVariantOut`, computed per model (`any(fab.is_rotatable and roll_width >= effective_drop_cm)` across active SKUs of that model), ensuring non-rotatable fabrics always report `can_rotate=False` and rotatable models preserve `can_rotate=True` even when rotation is toggled off.
  3. Add unit/integration tests in `tests/test_quick_quote_rotation_toggle.py`.

## 2. Verification Plan (Single-Run Rule)
- Run once in `cotizador-tono-persianas-api/`:
  - `uv run pytest`
  - FastAPI startup check (`GET /api/v1/health`).
