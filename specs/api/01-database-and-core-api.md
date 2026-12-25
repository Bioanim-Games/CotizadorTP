# Specification: PostgreSQL DDL, Auth, Master Catalog, Two-Layer Pricing & Inventory API

## 1. Scope & Impact Summary
- **Target Subproject**: `cotizador-tono-persianas-api/` (Milestone 1)
- **Goal**: Establish the Single Source of Truth PostgreSQL schema (Supabase-ready), Supabase Auth JWT + role verification (`owner` / `operator`), Master Catalog (`1..N` extensible roll widths, shared `internal_code`, pack-to-base-unit conversion), Two-Layer Pricing (`purchase_records` append-only history + `material_effective_prices` 6-month lookback view), Inventory Movements, and Tool Custody.

---

## 2. PostgreSQL Enums & Core Tables

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE user_role AS ENUM ('owner', 'operator');
CREATE TYPE material_type AS ENUM ('FABRIC', 'HARDWARE', 'CONSUMABLE', 'SERVICE', 'REPAIR');
CREATE TYPE stock_movement_type AS ENUM ('IN', 'OUT', 'ADJUSTMENT', 'PURCHASE', 'QUOTE_CONSUMPTION');
CREATE TYPE tool_status AS ENUM ('AVAILABLE', 'IN_USE', 'MAINTENANCE', 'LOST');
CREATE TYPE tool_custody_action AS ENUM ('CHECK_OUT', 'CHECK_IN', 'MAINTENANCE', 'LOST');
CREATE TYPE bom_calc_rule AS ENUM (
  'PER_BLIND',
  'PER_LINEAR_METER_WIDTH',
  'PER_LINEAR_METER_HEIGHT',
  'PER_LIENZO',
  'FIXED'
);
CREATE TYPE quote_status AS ENUM ('BORRADOR', 'ENVIADA', 'VENDIDA', 'CANCELADA');
CREATE TYPE discount_type AS ENUM ('NONE', 'PERCENT', 'FIXED');
CREATE TYPE override_target_type AS ENUM ('QUOTE', 'BLIND', 'BOM_ITEM');
CREATE TYPE pdf_source_type AS ENUM ('SERVER_WEASYPRINT', 'PWA_FALLBACK');
```

### 2.1 Identity & Business Settings (`business_settings`, `payment_installment_plans`)
- `user_profiles`: `id UUID PRIMARY KEY` (matches Supabase Auth `auth.users.id`), `email TEXT UNIQUE`, `full_name TEXT`, `role user_role`, `is_active BOOLEAN`.
- `business_settings` (singleton `id = 1`):
  - `brand_name = 'Toño Persianas'`, `slogan`, `values_line`
  - `default_markup_multiplier = 2.4500`
  - `default_currency_code = 'MXN'`, `default_currency_suffix = 'M.N.'`
  - `default_tax_enabled = TRUE`, `default_tax_label = 'IVA'`, `default_tax_rate = 0.1600`
  - Authoritative Rule 3 clearances: `default_clearance_top_cm = 10.00`, `default_clearance_bottom_cm = 10.00`, `default_clearance_left_cm = 10.00`, `default_clearance_right_cm = 10.00`, `tube_allowance_cm = 30.00`
  - `price_lookback_months = 6`
  - JSONB fields: `commercial_terms`, `payment_methods`, `contact_info`, `default_observations`, `promo_banner_config`.
- `payment_installment_plans`: `id UUID`, `months SMALLINT UNIQUE`, `label TEXT` (e.g., `'3 PAGOS*'`), `commission_rate NUMERIC(6,4)`, `is_active BOOLEAN`, `display_order SMALLINT`.

### 2.2 Master Catalog, Extensible Roll Widths & Two-Layer Pricing
- `fabric_categories`: `id UUID`, `code VARCHAR(32) UNIQUE`, `name TEXT`, `is_active`, `display_order`.
- `materials`:
  - `id UUID PRIMARY KEY` (unique per item/variant)
  - `internal_code VARCHAR(32) NOT NULL` (consistent across all tables; NOT forced unique across color/model variants — unique composite `(internal_code, COALESCE(model,''), COALESCE(color_variant,''))`)
  - `name`, `material_type`, `fabric_category_id`, `product_type`, `model`, `color_variant`
  - `pack_unit_of_measure`, `pack_yield` (e.g., `5.8`, `50`, `250`, `1.0`), `base_unit_of_measure` (`m`, `m2`, `pza`, `jgo`, `servicio`)
  - `is_rotatable`, `max_width_cm`, `max_height_cm`, `max_area_m2`, `min_width_cm`, `min_height_cm`
  - `current_stock`, `min_stock_alert`, `is_active`, `notes`.
- `material_roll_widths`: extensible `1..N` rows per fabric `(material_id, roll_width_cm)` with `UNIQUE(material_id, roll_width_cm)`.
- **Layer 1 — `purchase_records` (Append-Only Full Purchase History)**:
  - Unique `id UUID PRIMARY KEY`, `material_id FK`, `internal_code_snapshot`, `supplier_name`, `quantity`, `unit_price_sin_iva`, `unit_price_con_iva`, `base_unit_price` (`unit_price_sin_iva / pack_yield`), `currency_code`, `purchased_at`, `invoice_ref`, `notes`, `row_fingerprint` (partial unique index skipping only exact duplicates), `recorded_by`, `created_at`.
- **Layer 2 — `material_effective_prices` (PostgreSQL View / Derived Last-6-Months Pricing)**:
  - Selects `MAX(unit_price_sin_iva)` and `MAX(base_unit_price)` over `purchased_at >= now() - INTERVAL '6 months'`.
  - Falls back to all-time highest price with `stale_price_warning = TRUE` (`⚠️ >6 meses sin compra`, `price_source = 'HISTORICAL_FALLBACK'`), or `0` with `price_source = 'NO_HISTORY'` if 0 purchases exist.
- `inventory_movements`: `id`, `material_id`, `movement_type`, `quantity_delta`, `stock_after`, `reference_type`, `reference_id`, `reason`, `performed_by`, `created_at`.
- `tools` & `tool_custody_logs`: track tool status (`AVAILABLE`, `IN_USE`, `MAINTENANCE`, `LOST`), current custodian, and full check-out/check-in history.

---

## 3. Core REST API Endpoints (`/api/v1`)
- `GET /api/v1/health` — DB + `PDF_STORAGE_DIR` health check.
- `GET /api/v1/auth/me` — authenticated `user_profiles` record.
- `GET / PATCH /api/v1/settings` — read/update `business_settings` & `payment_installment_plans` (`PATCH` Owner-only).
- `GET / POST / PATCH /api/v1/catalog/materials` — CRUD materials & physical limits.
- `POST / DELETE /api/v1/catalog/materials/{id}/roll-widths` — manage `1..N` roll widths.
- `GET /api/v1/catalog/sync-bundle` — single Dexie offline cache snapshot.
- `GET / POST /api/v1/purchases` — append-only purchase registration (atomically logs `PURCHASE` inventory movement).
- `GET /api/v1/pricing/effective` — reads `material_effective_prices`.
- `GET / POST /api/v1/inventory/movements` — stock adjustments & history.
- `GET / POST / PATCH /api/v1/tools` & `POST /api/v1/tools/{id}/custody` — tools custody log.
- `GET / POST / PATCH /api/v1/clients` — client directory.

---

## 4. Verification Plan (Single-Run Rule)
- Run once: `uv run pytest` covering EC-01, EC-02, EC-03, EC-21 + auth/inventory/tools tests, and FastAPI startup check.
