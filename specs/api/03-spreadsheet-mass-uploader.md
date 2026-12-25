# Specification: Safe Spreadsheet Mass Uploader (`.xlsx` / `.csv`)

## 1. Scope & Impact Summary
- **Target Subproject**: `cotizador-tono-persianas-api/` (Milestone 1) + `cotizador-tono-persianas-ui/` (Milestone 3)
- **Goal**: Enable uploading Excel/Google Sheets exports (`.xlsx` or `.csv`) to populate PostgreSQL safely without accidentally overwriting existing records, while preserving append-only purchase history rows with unique UUID IDs and consistent `internal_code` across all tables.

---

## 2. Core Data Integrity Rules
1. **Shared `internal_code`, Unique Row IDs**:
   - Multiple fabric variants (e.g., different colors/roll widths under `SENT02`) share `internal_code` while each variant has its own unique `materials.id` (UUID).
   - Every material price/purchase row **ALWAYS inserts a NEW row** into `purchase_records` with its own unique `id` (UUID) whenever price or date is new — never overwriting historical prices/dates.
   - Only exact-fingerprint duplicate rows `(material_id, purchased_at, unit_price_sin_iva, quantity, supplier_name, invoice_ref)` are skipped on re-upload.
2. **Never Auto-Update Existing Catalog/Settings Rows**:
   - Dry-run comparison classifies rows into `NEW` (new catalog/roll-width items), `APPEND` (new purchase history rows), `UNCHANGED` (skipped), `CHANGED` (existing records with differing fields), and `INVALID` (validation errors).
   - Default apply (`apply_updates = false`) inserts **ONLY `NEW` and `APPEND` rows**, leaving existing rows 100% untouched.
3. **Diff Review + Double-Confirmed Permanent Overwrite**:
   - Preview lists exact change count (`Se encontraron N cambios`) and field-by-field diffs (`Hoja | Código | Registro | Campo | Valor Actual → Valor Nuevo`).
   - Applying updates requires BOTH `apply_updates = true` AND `confirm_permanent_override = true` (triggered only after the user confirms a second red warning modal stating that old DB values will be permanently overwritten).
   - Every applied import writes an immutable `import_audit_logs` record.

---

## 3. Database Tables
- `import_preview_sessions`: stages parsed dry-run results (`id`, `filename`, `file_sha256`, `summary`, `new_rows`, `append_purchase_rows`, `changed_rows`, `invalid_rows`, `created_by`, `expires_at`, `applied_at`).
- `import_audit_logs`: immutable audit record (`id`, `preview_session_id`, `filename`, `file_sha256`, `inserted_count`, `appended_purchases_count`, `updated_count`, `skipped_count`, `permanent_override_confirmed`, `diff_snapshot`, `performed_by`, `created_at`).

---

## 4. API Endpoints (`/api/v1/imports`)
- `GET /api/v1/imports/template` — returns downloadable Spanish `.xlsx` template with clean tabs (`Catalogo_Materiales`, `Anchos_Rollo`, `Historial_Compras`, `Reglas_Parametros`).
- `POST /api/v1/imports/preview` — `multipart/form-data` (`.xlsx` or `.csv`); performs read-only compare and returns `preview_session_id`, summary counts, `changes[]` (with `change_id` and field diffs), and `invalid_rows[]`.
- `POST /api/v1/imports/apply` — body `{ preview_session_id, apply_updates, confirm_permanent_override, selected_change_ids }`:
  - `apply_updates = true` without `confirm_permanent_override = true` → HTTP `409 Conflict` (`PERMANENT_OVERRIDE_CONFIRMATION_REQUIRED`).
  - Executes transactionally and returns final applied counts + `audit_log_id`.

---

## 5. Edge Cases & Verification (Single-Run Rule)
- Mandatory `pytest` coverage for **EC-18, EC-19, EC-20, EC-21**.
- Run once: `uv run pytest`.
