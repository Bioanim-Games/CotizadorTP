"""Initial PostgreSQL schema for Toño Persianas (DDL + 6-month view + VENDIDA triggers).

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-24
"""

from alembic import op

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None

UPGRADE_SQL = """
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE user_role AS ENUM ('owner', 'operator');
CREATE TYPE material_type AS ENUM ('FABRIC', 'HARDWARE', 'CONSUMABLE', 'SERVICE', 'REPAIR');
CREATE TYPE stock_movement_type AS ENUM ('IN', 'OUT', 'ADJUSTMENT', 'PURCHASE', 'QUOTE_CONSUMPTION');
CREATE TYPE tool_status AS ENUM ('AVAILABLE', 'IN_USE', 'MAINTENANCE', 'LOST');
CREATE TYPE tool_custody_action AS ENUM ('CHECK_OUT', 'CHECK_IN', 'MAINTENANCE', 'LOST');
CREATE TYPE bom_calc_rule AS ENUM (
  'PER_BLIND', 'PER_LINEAR_METER_WIDTH', 'PER_LINEAR_METER_HEIGHT', 'PER_LIENZO', 'FIXED'
);
CREATE TYPE quote_status AS ENUM ('BORRADOR', 'ENVIADA', 'VENDIDA', 'CANCELADA');
CREATE TYPE discount_type AS ENUM ('NONE', 'PERCENT', 'FIXED');
CREATE TYPE override_target_type AS ENUM ('QUOTE', 'BLIND', 'BOM_ITEM');
CREATE TYPE pdf_source_type AS ENUM ('SERVER_WEASYPRINT', 'PWA_FALLBACK');

CREATE TABLE user_profiles (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'operator',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE business_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  brand_name TEXT NOT NULL DEFAULT 'Toño Persianas',
  slogan TEXT NOT NULL DEFAULT 'Renovamos con satisfacción el ambiente de tu vida',
  values_line TEXT NOT NULL DEFAULT 'HONESTIDAD - PROFESIONALISMO - CONFIANZA',
  default_markup_multiplier NUMERIC(6, 4) NOT NULL DEFAULT 2.4500 CHECK (default_markup_multiplier > 0),
  default_currency_code VARCHAR(3) NOT NULL DEFAULT 'MXN',
  default_currency_suffix VARCHAR(10) NOT NULL DEFAULT 'M.N.',
  default_tax_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  default_tax_label VARCHAR(20) NOT NULL DEFAULT 'IVA',
  default_tax_rate NUMERIC(5, 4) NOT NULL DEFAULT 0.1600 CHECK (default_tax_rate >= 0 AND default_tax_rate <= 1),
  default_clearance_top_cm NUMERIC(6, 2) NOT NULL DEFAULT 10.00 CHECK (default_clearance_top_cm >= 0),
  default_clearance_bottom_cm NUMERIC(6, 2) NOT NULL DEFAULT 10.00 CHECK (default_clearance_bottom_cm >= 0),
  default_clearance_left_cm NUMERIC(6, 2) NOT NULL DEFAULT 10.00 CHECK (default_clearance_left_cm >= 0),
  default_clearance_right_cm NUMERIC(6, 2) NOT NULL DEFAULT 10.00 CHECK (default_clearance_right_cm >= 0),
  tube_allowance_cm NUMERIC(6, 2) NOT NULL DEFAULT 30.00 CHECK (tube_allowance_cm >= 0),
  price_lookback_months SMALLINT NOT NULL DEFAULT 6 CHECK (price_lookback_months >= 1),
  commercial_terms JSONB NOT NULL DEFAULT '[]'::jsonb,
  payment_methods JSONB NOT NULL DEFAULT '{}'::jsonb,
  contact_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  default_observations JSONB NOT NULL DEFAULT '[]'::jsonb,
  promo_banner_config JSONB NOT NULL DEFAULT '{"enabled": false}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE payment_installment_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  months SMALLINT NOT NULL UNIQUE CHECK (months > 0),
  label TEXT NOT NULL,
  commission_rate NUMERIC(6, 4) NOT NULL CHECK (commission_rate >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order SMALLINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE fabric_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(32) NOT NULL UNIQUE,
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  internal_code VARCHAR(32) NOT NULL,
  name TEXT NOT NULL,
  material_type material_type NOT NULL,
  fabric_category_id UUID REFERENCES fabric_categories(id),
  product_type TEXT,
  model TEXT,
  color_variant TEXT,
  pack_unit_of_measure VARCHAR(20) NOT NULL DEFAULT 'pza',
  pack_yield NUMERIC(10, 4) NOT NULL DEFAULT 1.0000 CHECK (pack_yield > 0),
  base_unit_of_measure VARCHAR(20) NOT NULL DEFAULT 'pza',
  is_rotatable BOOLEAN NOT NULL DEFAULT FALSE,
  max_width_cm NUMERIC(7, 2) CHECK (max_width_cm IS NULL OR max_width_cm > 0),
  max_height_cm NUMERIC(7, 2) CHECK (max_height_cm IS NULL OR max_height_cm > 0),
  max_area_m2 NUMERIC(7, 2) CHECK (max_area_m2 IS NULL OR max_area_m2 > 0),
  min_width_cm NUMERIC(7, 2) CHECK (min_width_cm IS NULL OR min_width_cm >= 0),
  min_height_cm NUMERIC(7, 2) CHECK (min_height_cm IS NULL OR min_height_cm >= 0),
  current_stock NUMERIC(12, 3) NOT NULL DEFAULT 0,
  min_stock_alert NUMERIC(12, 3) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_materials_internal_code ON materials(internal_code);
CREATE UNIQUE INDEX uq_materials_variant_identity ON materials (
  internal_code, COALESCE(model, ''), COALESCE(color_variant, '')
);

CREATE TABLE material_roll_widths (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id UUID NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  roll_width_cm NUMERIC(7, 2) NOT NULL CHECK (roll_width_cm > 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order SMALLINT NOT NULL DEFAULT 0,
  UNIQUE (material_id, roll_width_cm)
);
CREATE INDEX idx_roll_widths_material ON material_roll_widths(material_id) WHERE is_active = TRUE;

CREATE TABLE purchase_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id UUID NOT NULL REFERENCES materials(id),
  internal_code_snapshot VARCHAR(32) NOT NULL,
  supplier_name TEXT NOT NULL,
  quantity NUMERIC(12, 3) NOT NULL CHECK (quantity > 0),
  unit_price_sin_iva NUMERIC(12, 4) NOT NULL CHECK (unit_price_sin_iva >= 0),
  unit_price_con_iva NUMERIC(12, 4) CHECK (unit_price_con_iva IS NULL OR unit_price_con_iva >= 0),
  base_unit_price NUMERIC(12, 4) NOT NULL CHECK (base_unit_price >= 0),
  currency_code VARCHAR(3) NOT NULL DEFAULT 'MXN',
  purchased_at TIMESTAMPTZ NOT NULL,
  invoice_ref TEXT,
  notes TEXT,
  row_fingerprint VARCHAR(64),
  recorded_by UUID NOT NULL REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_purchases_material_date ON purchase_records(material_id, purchased_at DESC);
CREATE INDEX idx_purchases_code_date ON purchase_records(internal_code_snapshot, purchased_at DESC);
CREATE UNIQUE INDEX uq_purchases_row_fingerprint ON purchase_records(row_fingerprint)
  WHERE row_fingerprint IS NOT NULL;

CREATE OR REPLACE VIEW material_effective_prices AS
WITH cfg AS (
  SELECT price_lookback_months FROM business_settings WHERE id = 1
),
recent_6m AS (
  SELECT
    pr.material_id,
    MAX(pr.unit_price_sin_iva) AS max_unit_price_6m,
    MAX(pr.base_unit_price) AS max_base_unit_price_6m,
    COUNT(*) AS purchases_6m_count
  FROM purchase_records pr
  CROSS JOIN cfg
  WHERE pr.purchased_at >= now() - make_interval(months => cfg.price_lookback_months)
  GROUP BY pr.material_id
),
all_time AS (
  SELECT
    pr.material_id,
    MAX(pr.unit_price_sin_iva) AS max_unit_price_all,
    MAX(pr.base_unit_price) AS max_base_unit_price_all,
    MAX(pr.purchased_at) AS last_purchased_at
  FROM purchase_records pr
  GROUP BY pr.material_id
)
SELECT
  m.id AS material_id,
  m.internal_code,
  COALESCE(r.max_unit_price_6m, a.max_unit_price_all, 0::numeric) AS effective_unit_price,
  COALESCE(r.max_base_unit_price_6m, a.max_base_unit_price_all, 0::numeric) AS effective_base_unit_price,
  COALESCE(r.purchases_6m_count, 0) AS purchases_6m_count,
  a.last_purchased_at,
  (COALESCE(r.purchases_6m_count, 0) = 0) AS stale_price_warning,
  CASE
    WHEN COALESCE(r.purchases_6m_count, 0) > 0 THEN 'LAST_6_MONTHS_MAX'
    WHEN a.last_purchased_at IS NOT NULL THEN 'HISTORICAL_FALLBACK'
    ELSE 'NO_HISTORY'
  END AS price_source
FROM materials m
LEFT JOIN recent_6m r ON r.material_id = m.id
LEFT JOIN all_time a ON a.material_id = m.id;

CREATE TABLE inventory_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id UUID NOT NULL REFERENCES materials(id),
  movement_type stock_movement_type NOT NULL,
  quantity_delta NUMERIC(12, 3) NOT NULL,
  stock_after NUMERIC(12, 3) NOT NULL,
  reference_type VARCHAR(32),
  reference_id UUID,
  reason TEXT NOT NULL,
  performed_by UUID NOT NULL REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_inv_movements_material ON inventory_movements(material_id, created_at DESC);

CREATE TABLE tools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(32) NOT NULL UNIQUE,
  name TEXT NOT NULL,
  serial_number TEXT,
  status tool_status NOT NULL DEFAULT 'AVAILABLE',
  current_custodian_id UUID REFERENCES user_profiles(id),
  condition_notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE tool_custody_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tool_id UUID NOT NULL REFERENCES tools(id),
  custodian_id UUID REFERENCES user_profiles(id),
  action tool_custody_action NOT NULL,
  condition_notes TEXT,
  performed_by UUID NOT NULL REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_tool_custody_tool ON tool_custody_logs(tool_id, created_at DESC);

CREATE TABLE bom_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(64) NOT NULL UNIQUE,
  name TEXT NOT NULL,
  fabric_category_id UUID REFERENCES fabric_categories(id),
  is_master BOOLEAN NOT NULL DEFAULT TRUE,
  parent_template_id UUID REFERENCES bom_templates(id),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID NOT NULL REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE bom_template_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID NOT NULL REFERENCES bom_templates(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES materials(id),
  calc_rule bom_calc_rule NOT NULL,
  quantity_factor NUMERIC(10, 4) NOT NULL DEFAULT 1.0000 CHECK (quantity_factor > 0),
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  phone VARCHAR(40),
  email TEXT,
  address TEXT,
  notes TEXT,
  created_by UUID NOT NULL REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE quote_year_counters (
  year SMALLINT PRIMARY KEY,
  last_seq INTEGER NOT NULL DEFAULT 0 CHECK (last_seq >= 0)
);

CREATE TABLE quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID REFERENCES clients(id),
  client_name_snapshot TEXT NOT NULL,
  folio_base VARCHAR(24) NOT NULL UNIQUE,
  folio_year SMALLINT NOT NULL,
  yearly_seq INTEGER CHECK (yearly_seq IS NULL OR yearly_seq > 0),
  folio_display VARCHAR(36) NOT NULL UNIQUE,
  status quote_status NOT NULL DEFAULT 'BORRADOR',
  currency_code VARCHAR(3) NOT NULL DEFAULT 'MXN',
  currency_suffix VARCHAR(10) NOT NULL DEFAULT 'M.N.',
  tax_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  tax_label VARCHAR(20) NOT NULL DEFAULT 'IVA',
  tax_rate NUMERIC(5, 4) NOT NULL DEFAULT 0.1600,
  markup_multiplier NUMERIC(6, 4) NOT NULL DEFAULT 2.4500 CHECK (markup_multiplier > 0),
  discount_code VARCHAR(32),
  discount_label TEXT,
  discount_type discount_type NOT NULL DEFAULT 'NONE',
  discount_value NUMERIC(12, 4) NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
  subtotal_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  taxable_base NUMERIC(12, 2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_blinds_count INTEGER NOT NULL DEFAULT 0,
  has_manual_overrides BOOLEAN NOT NULL DEFAULT FALSE,
  has_stale_prices BOOLEAN NOT NULL DEFAULT FALSE,
  observations TEXT,
  calculation_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  cloned_from_quote_id UUID REFERENCES quotes(id),
  created_by UUID NOT NULL REFERENCES user_profiles(id),
  updated_by UUID NOT NULL REFERENCES user_profiles(id),
  sent_at TIMESTAMPTZ,
  sold_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (folio_year, yearly_seq)
);
CREATE INDEX idx_quotes_year_status ON quotes(folio_year, status);
CREATE INDEX idx_quotes_client ON quotes(client_id);

CREATE TABLE quote_blinds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id UUID NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  room_label TEXT,
  material_id UUID NOT NULL REFERENCES materials(id),
  internal_code_snapshot VARCHAR(32) NOT NULL,
  fabric_name_snapshot TEXT NOT NULL,
  width_cm NUMERIC(7, 2) NOT NULL CHECK (width_cm > 0),
  height_cm NUMERIC(7, 2) NOT NULL CHECK (height_cm > 0),
  clearance_top_cm NUMERIC(6, 2) NOT NULL DEFAULT 10.00 CHECK (clearance_top_cm >= 0),
  clearance_bottom_cm NUMERIC(6, 2) NOT NULL DEFAULT 10.00 CHECK (clearance_bottom_cm >= 0),
  clearance_left_cm NUMERIC(6, 2) NOT NULL DEFAULT 10.00 CHECK (clearance_left_cm >= 0),
  clearance_right_cm NUMERIC(6, 2) NOT NULL DEFAULT 10.00 CHECK (clearance_right_cm >= 0),
  clearance_overrides JSONB NOT NULL DEFAULT '[]'::jsonb,
  tube_allowance_cm NUMERIC(6, 2) NOT NULL DEFAULT 30.00 CHECK (tube_allowance_cm >= 0),
  effective_width_cm NUMERIC(7, 2) NOT NULL,
  effective_drop_cm NUMERIC(7, 2) NOT NULL,
  selected_roll_width_cm NUMERIC(7, 2) NOT NULL,
  is_rotated BOOLEAN NOT NULL DEFAULT FALSE,
  calculated_lienzos SMALLINT NOT NULL CHECK (calculated_lienzos >= 1),
  applied_lienzos SMALLINT NOT NULL CHECK (applied_lienzos >= 1),
  lienzo_override_reason TEXT,
  fabric_linear_meters NUMERIC(10, 4) NOT NULL,
  fabric_unit_price_snapshot NUMERIC(12, 4) NOT NULL,
  stale_price_warning BOOLEAN NOT NULL DEFAULT FALSE,
  bom_template_id UUID REFERENCES bom_templates(id),
  fabric_cost NUMERIC(12, 2) NOT NULL,
  hardware_cost NUMERIC(12, 2) NOT NULL,
  unit_net_price NUMERIC(12, 2) NOT NULL,
  quantity SMALLINT NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  line_total_net NUMERIC(12, 2) NOT NULL,
  price_per_m2 NUMERIC(12, 2) NOT NULL,
  warnings JSONB NOT NULL DEFAULT '[]'::jsonb
);
CREATE INDEX idx_quote_blinds_quote ON quote_blinds(quote_id, sort_order);

CREATE TABLE quote_bom_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id UUID NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  quote_blind_id UUID NOT NULL REFERENCES quote_blinds(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES materials(id),
  internal_code_snapshot VARCHAR(32) NOT NULL,
  material_name_snapshot TEXT NOT NULL,
  quantity NUMERIC(10, 4) NOT NULL CHECK (quantity > 0),
  unit_of_measure VARCHAR(20) NOT NULL,
  unit_price_snapshot NUMERIC(12, 4) NOT NULL,
  stale_price_warning BOOLEAN NOT NULL DEFAULT FALSE,
  line_cost NUMERIC(12, 2) NOT NULL,
  is_manual_edit BOOLEAN NOT NULL DEFAULT FALSE,
  override_reason TEXT
);
CREATE INDEX idx_quote_bom_blind ON quote_bom_items(quote_blind_id);

CREATE TABLE quote_service_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id UUID NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  material_id UUID REFERENCES materials(id),
  code_snapshot VARCHAR(32) NOT NULL,
  description TEXT NOT NULL,
  quantity NUMERIC(10, 2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
  line_total NUMERIC(12, 2) NOT NULL,
  sort_order SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE quote_override_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id UUID NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  target_type override_target_type NOT NULL,
  target_id UUID,
  field_name VARCHAR(64) NOT NULL,
  calculated_value TEXT NOT NULL,
  overridden_value TEXT NOT NULL,
  reason TEXT NOT NULL,
  overridden_by UUID NOT NULL REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_override_logs_quote ON quote_override_logs(quote_id);

CREATE TABLE quote_pdfs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id UUID NOT NULL REFERENCES quotes(id),
  folio_display_snapshot VARCHAR(36) NOT NULL,
  storage_provider VARCHAR(32) NOT NULL DEFAULT 'LOCAL_DISK',
  storage_path TEXT NOT NULL,
  source_type pdf_source_type NOT NULL,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0),
  sha256_hash VARCHAR(64) NOT NULL,
  override_confirmed_at TIMESTAMPTZ,
  created_by UUID NOT NULL REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_quote_pdfs_quote ON quote_pdfs(quote_id, created_at DESC);

CREATE TABLE import_preview_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filename TEXT NOT NULL,
  file_sha256 VARCHAR(64) NOT NULL,
  summary JSONB NOT NULL,
  new_rows JSONB NOT NULL DEFAULT '[]'::jsonb,
  append_purchase_rows JSONB NOT NULL DEFAULT '[]'::jsonb,
  changed_rows JSONB NOT NULL DEFAULT '[]'::jsonb,
  invalid_rows JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by UUID NOT NULL REFERENCES user_profiles(id),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '2 hours'),
  applied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE import_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  preview_session_id UUID REFERENCES import_preview_sessions(id),
  filename TEXT NOT NULL,
  file_sha256 VARCHAR(64) NOT NULL,
  inserted_count INTEGER NOT NULL DEFAULT 0,
  appended_purchases_count INTEGER NOT NULL DEFAULT 0,
  updated_count INTEGER NOT NULL DEFAULT 0,
  skipped_count INTEGER NOT NULL DEFAULT 0,
  permanent_override_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  diff_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  performed_by UUID NOT NULL REFERENCES user_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION prevent_vendida_quote_mutation()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status = 'VENDIDA' THEN
    RAISE EXCEPTION 'La cotización % está en estado VENDIDA y es de solo lectura.', OLD.folio_display
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_quotes_vendida_immutable
BEFORE UPDATE OR DELETE ON quotes
FOR EACH ROW EXECUTE FUNCTION prevent_vendida_quote_mutation();

CREATE OR REPLACE FUNCTION prevent_vendida_child_mutation()
RETURNS TRIGGER AS $$
DECLARE
  v_quote_id UUID;
  v_status quote_status;
BEGIN
  v_quote_id := COALESCE(NEW.quote_id, OLD.quote_id);
  SELECT status INTO v_status FROM quotes WHERE id = v_quote_id;
  IF v_status = 'VENDIDA' THEN
    RAISE EXCEPTION 'No se pueden modificar elementos de una cotización VENDIDA.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_quote_blinds_immutable
BEFORE INSERT OR UPDATE OR DELETE ON quote_blinds
FOR EACH ROW EXECUTE FUNCTION prevent_vendida_child_mutation();

CREATE TRIGGER trg_quote_bom_immutable
BEFORE INSERT OR UPDATE OR DELETE ON quote_bom_items
FOR EACH ROW EXECUTE FUNCTION prevent_vendida_child_mutation();

CREATE TRIGGER trg_quote_services_immutable
BEFORE INSERT OR UPDATE OR DELETE ON quote_service_items
FOR EACH ROW EXECUTE FUNCTION prevent_vendida_child_mutation();
"""


def upgrade() -> None:
    op.execute(UPGRADE_SQL)


def downgrade() -> None:
    op.execute(
        """
        DROP VIEW IF EXISTS material_effective_prices;
        DROP TABLE IF EXISTS import_audit_logs, import_preview_sessions, quote_pdfs,
          quote_override_logs, quote_service_items, quote_bom_items, quote_blinds,
          quotes, quote_year_counters, clients, bom_template_items, bom_templates,
          tool_custody_logs, tools, inventory_movements, purchase_records,
          material_roll_widths, materials, fabric_categories,
          payment_installment_plans, business_settings, user_profiles CASCADE;
        DROP FUNCTION IF EXISTS prevent_vendida_quote_mutation() CASCADE;
        DROP FUNCTION IF EXISTS prevent_vendida_child_mutation() CASCADE;
        DROP TYPE IF EXISTS pdf_source_type, override_target_type, discount_type,
          quote_status, bom_calc_rule, tool_custody_action, tool_status,
          stock_movement_type, material_type, user_role CASCADE;
        """
    )
