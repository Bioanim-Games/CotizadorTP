"""Phase 2: admin role, quote ownership, reversible cancellation, supplier_name, custom/manual BOM overrides.

Revision ID: 0004_phase2_ownership_catalog
Revises: 0003_final_products_catalog
Create Date: 2026-12-25
"""

from alembic import op

revision = "0004_phase2_ownership_catalog"
down_revision = "0003_final_products_catalog"
branch_labels = None
depends_on = None

UPGRADE_SQL = """
ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'admin';

ALTER TABLE quotes ADD COLUMN IF NOT EXISTS owner_user_id UUID REFERENCES user_profiles(id);
UPDATE quotes SET owner_user_id = created_by WHERE owner_user_id IS NULL;
ALTER TABLE quotes ALTER COLUMN owner_user_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS idx_quotes_owner_user ON quotes(owner_user_id);

ALTER TABLE quotes ADD COLUMN IF NOT EXISTS cancelled_from_status quote_status NULL;

CREATE OR REPLACE FUNCTION prevent_vendida_quote_mutation()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' AND OLD.status = 'VENDIDA' THEN
    RAISE EXCEPTION 'No se puede eliminar una cotización en estado VENDIDA.'
      USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'VENDIDA' THEN
    IF NEW.status IS DISTINCT FROM OLD.status
       OR NEW.folio_display IS DISTINCT FROM OLD.folio_display
       OR NEW.client_name_snapshot IS DISTINCT FROM OLD.client_name_snapshot
       OR NEW.subtotal_amount IS DISTINCT FROM OLD.subtotal_amount
       OR NEW.discount_amount IS DISTINCT FROM OLD.discount_amount
       OR NEW.tax_amount IS DISTINCT FROM OLD.tax_amount
       OR NEW.total_amount IS DISTINCT FROM OLD.total_amount
       OR NEW.markup_multiplier IS DISTINCT FROM OLD.markup_multiplier
       OR NEW.observations IS DISTINCT FROM OLD.observations
       OR NEW.calculation_snapshot IS DISTINCT FROM OLD.calculation_snapshot
    THEN
      RAISE EXCEPTION 'Las cotizaciones VENDIDA son inmutables (solo Dueño o Administrador puede reasignar propietario).'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

ALTER TABLE materials ADD COLUMN IF NOT EXISTS supplier_name TEXT NULL;

ALTER TABLE quote_blinds ADD COLUMN IF NOT EXISTS manual_material_override BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE quote_bom_items ALTER COLUMN material_id DROP NOT NULL;
ALTER TABLE quote_bom_items ADD COLUMN IF NOT EXISTS is_custom_item BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE quote_bom_items ADD COLUMN IF NOT EXISTS manual_unit_price NUMERIC(12, 4) NULL;
"""


def upgrade() -> None:
    op.execute(UPGRADE_SQL)


def downgrade() -> None:
    op.execute(
        """
        ALTER TABLE quote_bom_items DROP COLUMN IF EXISTS manual_unit_price;
        ALTER TABLE quote_bom_items DROP COLUMN IF EXISTS is_custom_item;
        ALTER TABLE quote_blinds DROP COLUMN IF EXISTS manual_material_override;
        ALTER TABLE materials DROP COLUMN IF EXISTS supplier_name;
        ALTER TABLE quotes DROP COLUMN IF EXISTS cancelled_from_status;
        DROP INDEX IF EXISTS idx_quotes_owner_user;
        ALTER TABLE quotes DROP COLUMN IF EXISTS owner_user_id;
        """
    )
