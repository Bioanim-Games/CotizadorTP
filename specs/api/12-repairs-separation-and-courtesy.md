# Specification: Separate Final Products vs Repair Services, Optional Fabric & Courtesy ($0) Pricing (API)

## 1. Scope & Impact Summary
- **Target Subproject**: `cotizador-tono-persianas-api/`
- **Total Files Affected**: 16 files (3 new, 13 modified, 0 deleted), all strictly ≤ 400 lines.
- **Key Deliverables**:
  1. Add `catalog_kind` (`PRODUCT` | `SERVICE`, default `PRODUCT`) on `products` and `bom_templates` via Alembic migration `0007_catalog_kind_and_courtesy_repairs.py` + idempotent SQLite upgrade helper (`sqlite_migrations.py`), backfilling `REPT*` / `REPARACION*` products and `TMP-REP-*` / `Reparaci*` templates to `SERVICE` while keeping `CORT01`, `CORT03`, and `CORT04` as `PRODUCT`.
  2. Make `quote_blinds.material_id` nullable and add `include_fabric` (default `True`) and `is_courtesy` (default `False`) on `quote_blinds`, plus `is_courtesy` (default `False`) on `quote_service_items`.
  3. Support fabric-optional repairs (`include_fabric=False`) requiring at least 1 BOM insumo (HTTP 422 otherwise), courtesy pricing (`unit_net_price=0`, `line_total_net=0`, preserving reference `price_per_m2` and rendering `-` in `PRECIO` and `IMPORTE` in WeasyPrint PDF), courtesy fixed services (`VZ`), and `total_blinds_count` counting only `PRODUCT` blinds while keeping `1RP` folio compatibility for repair-only quotes.

## 2. Verification Plan (Single-Run Rule)
- Run once in `cotizador-tono-persianas-api/`:
  - `uv run pytest`
  - SQLite startup migration check on `dev_local.db` + FastAPI health check (`GET /api/v1/health`).
