"""Add Final Products table and link unique Cloth Material SKUs by roll width.

Revision ID: 0003_final_products_and_unique_materials
Revises: 0002_refinement_folio_contact
Create Date: 2026-12-24
"""

from alembic import op

revision = "0003_final_products_and_unique_materials"
down_revision = "0002_refinement_folio_contact"
branch_labels = None
depends_on = None

UPGRADE_SQL = """
CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_code VARCHAR(32) NOT NULL UNIQUE,
  name TEXT NOT NULL,
  product_type TEXT NOT NULL,
  fabric_category_id UUID REFERENCES fabric_categories(id),
  default_bom_template_id UUID REFERENCES bom_templates(id),
  is_rotatable BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE materials
  ADD COLUMN IF NOT EXISTS product_id UUID REFERENCES products(id),
  ADD COLUMN IF NOT EXISTS roll_width_cm NUMERIC(7, 2) CHECK (roll_width_cm IS NULL OR roll_width_cm > 0);

CREATE INDEX IF NOT EXISTS idx_materials_product ON materials(product_id);

ALTER TABLE quote_blinds
  ADD COLUMN IF NOT EXISTS product_id UUID REFERENCES products(id),
  ADD COLUMN IF NOT EXISTS product_code_snapshot VARCHAR(32);
"""

DOWNGRADE_SQL = """
ALTER TABLE quote_blinds
  DROP COLUMN IF EXISTS product_code_snapshot,
  DROP COLUMN IF EXISTS product_id;
ALTER TABLE materials
  DROP COLUMN IF EXISTS roll_width_cm,
  DROP COLUMN IF EXISTS product_id;
DROP TABLE IF EXISTS products;
"""


def upgrade() -> None:
    op.execute(UPGRADE_SQL)


def downgrade() -> None:
    op.execute(DOWNGRADE_SQL)
