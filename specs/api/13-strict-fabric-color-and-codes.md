# Specification: Strict Fabric Color Lock & Color-Encoded Fabric Creation (API)

## 1. Scope & Impact Summary
- **Target Subproject**: `cotizador-tono-persianas-api/`
- **Total Files Affected**: 6 files (1 new, 5 modified, 0 deleted), all strictly ≤ 400 lines.
- **Key Deliverables**:
  1. Enforce strict `(product_id, model, color_variant)` filtering in `cloth_sku_resolver.py` (removing silent fallback to other models/colors) and reject `manual_material_override` pointing to a different color with HTTP `422 COLOR_MISMATCH`.
  2. Add `color_variant` filter to `QuickQuoteRequest` and group `estimate_quick_quote()` strictly by `(model, color_variant)` so roll-width optimization only ever compares widths of the exact same color (never substituting a different color).
  3. Extend `InlineMaterialCreate` and `register_purchase()` with `product_id`, `model`, and `color_variant` (required when creating a new `FABRIC` material inline, returning `422 COLOR_REQUIRED` if omitted).
  4. Add comprehensive tests in `tests/test_color_lock_quoter_and_quick_quote.py`.

## 2. Verification Plan (Single-Run Rule)
- Run once in `cotizador-tono-persianas-api/`:
  - `uv run pytest`
  - FastAPI startup check (`GET /api/v1/health`).
