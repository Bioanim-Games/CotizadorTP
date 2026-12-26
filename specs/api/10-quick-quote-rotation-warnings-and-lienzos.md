# Specification: Quick Quote Rotation Visibility, Winner-Only Warnings & Per-Model Lienzos Recalculation (API)

## 1. Scope & Impact Summary
- **Target Subproject**: `cotizador-tono-persianas-api/`
- **Total Files Affected**: 3 modified (`src/api/schemas/quoter.py`, `src/api/services/quick_quote_service.py`, `tests/test_phase2b_suppliers_tools_and_quick_quote.py`), all strictly ≤ 400 lines.
- **Key Deliverables**:
  1. Extend `QuickQuoteVariantOut` with `calculated_lienzos`, `is_rotated`, `fabric_linear_meters`, and per-variant `warnings`.
  2. Keep automatic vertical rotation when `material.is_rotatable` and `roll_width_cm >= effective_drop_cm`, exposing `is_rotated=True` and `calculated_lienzos=1` transparently.
  3. Isolate `response.warnings`, `has_stale_prices`, and `min/max_estimated_total` strictly to winning per-model variants so discarded narrower rolls never leak contradictory warnings into the response.
  4. Support single-model inline recalculation via `POST /api/v1/quick-quote/estimate` with `model` + `manual_lienzos` (disabling rotation and recomputing fabric and `PER_LIENZO` BOM costs).

## 2. Verification Plan (Single-Run Rule)
- Run once in `cotizador-tono-persianas-api/`:
  - `uv run pytest`
  - FastAPI startup check (`GET /api/v1/health`).
