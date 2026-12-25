# Specification: Phase 2B — Suppliers, Code Change Audit History, Material/Tool Purchases, 11 Tool Statuses & Model-Split Quick Quote (API)

## 1. Scope & Impact Summary
- **Target Subproject**: `cotizador-tono-persianas-api/`
- **Total Files Affected**: 17 files (4 new, 13 modified, 0 deleted), all strictly ≤ 400 lines.
- **Key Deliverables**:
  1. New `suppliers` catalog table (`code`, `name`, `phone`, `email`, `notes`, `is_active`) seeded from existing purchase suppliers + CRUD endpoints (`GET/POST/PATCH/DELETE /api/v1/suppliers`).
  2. New `code_change_logs` audit table + `GET /api/v1/catalog/code-history`: renaming a supplier's short code (e.g. `MAX` → `MXD`) or a material/product code automatically updates linked catalog items and `purchase_records.internal_code_snapshot`, records every change in `code_change_logs`, and keeps **`VENDIDA` quote snapshots 100% frozen/immutable**.
  3. Extend `purchase_records` (`item_kind: MATERIAL | TOOL`, nullable `material_id`, `tool_id`, `item_description_snapshot`), backfill legacy `INS01..37` snapshots to real `[TIPO]-[DESC]-[PROV]` codes, auto-compute `unit_price_con_iva` when omitted, and support inline creation of new materials (Insumo, Consumible, Tela, Servicio) or tools directly from `POST /api/v1/purchases`.
  4. Expand `ToolStatus` to 11 Spanish operational statuses (`FUNCTIONAL`, `IN_USE`, `MAINTENANCE_CLOSE`, `MAINTENANCE_NEEDED`, `MAINTENANCE_PAST_DUE`, `REPAIR_NEEDED`, `AT_REPAIR`, `UNOPERATIONAL`, `LOST`, `SOLD`, `TRASHED`) + `PATCH /api/v1/tools/{id}/status`.
  5. Upgrade `POST /api/v1/quick-quote/estimate` to accept optional `model`, `bom_template_id`, and `bom_items_override`, returning per-model exact `variants` with both net and IVA totals.

## 2. Verification Plan (Single-Run Rule)
- Run once in `cotizador-tono-persianas-api/`:
  - `uv run pytest`
  - FastAPI startup check (`GET /api/v1/health`).
