# Specification: Phase 2 — Quote Ownership, Draft Deletion, Reversible Cancellation, Catalog CRUD, Insumo Codes & 1:1 Multi-Page PDF (API)

## 1. Scope & Impact Summary
- **Target Subproject**: `cotizador-tono-persianas-api/`
- **Total Files Affected**: 28 files (7 new, 21 modified, 0 deleted), all strictly ≤ 400 lines.
- **Key Deliverables**:
  1. Add `UserRole.ADMIN = "admin"` (`Administrador`) alongside `owner` (`Dueño`) and `operator` (`Operador`), plus `dev-admin` in `auth_dev_mode` and `GET /api/v1/users`.
  2. Add `quotes.owner_user_id` (visible to all users, mutation/delete/transition locked to owner/admin/current-owner) and `quotes.cancelled_from_status` for reversible cancellation (`POST /api/v1/quotes/{id}/restore`).
  3. Allow `owner`/`admin` to reassign `owner_user_id` even on `VENDIDA` quotes via updated SQL immutability triggers (`PATCH /api/v1/quotes/{id}/owner`).
  4. Allow `DELETE /api/v1/quotes/{id}` strictly for `BORRADOR` with `sent_at IS NULL` (returns `409 QUOTE_NOT_DELETABLE` once sent).
  5. Add CRUD endpoints for Final Products (`PATCH/DELETE /api/v1/catalog/products/{id}`), BOM Templates (`DELETE /api/v1/bom-templates/{id}`), and `Material.supplier_name` + deterministic `[TIPO]-[DESC]-[PROV]` insumo codes (migrating `INS01`..`INS37` safely).
  6. Support manual roll selection (`manual_material_override` + recommended roll comparison), manual BOM unit price overrides (`manual_unit_price` ignoring automatic rules without touching catalog/purchases), and free-text custom insumos (`material_id = NULL`, `is_custom_item = TRUE`).
  7. Strip redundant colored `⚠️`/`💡` emojis from backend warning strings, fix duplicated client product names, format IVA cleanly (`16%`), and align `quote.html` + `pdf_service.py` 1:1 with the App Preview on US Letter landscape with automatic multi-page cumulative subtotals.

## 2. Verification Plan (Single-Run Rule)
- Run once in `cotizador-tono-persianas-api/`:
  - `uv run pytest`
  - FastAPI startup / lifespan verification.
