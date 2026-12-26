"""Add is_service_item and custom_description columns to quote_blinds for flexible REP repairs.

Revision ID: 0008_flexible_repairs_desc
Revises: 0007_catalog_kind_and_courtesy
Create Date: 2026-12-25
"""

from alembic import op

revision = "0008_flexible_repairs_desc"
down_revision = "0007_catalog_kind_and_courtesy"
branch_labels = None
depends_on = None

UPGRADE_SQL = """
ALTER TABLE quote_blinds
  ADD COLUMN IF NOT EXISTS is_service_item BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS custom_description TEXT;

UPDATE quote_blinds
SET is_service_item = TRUE
WHERE include_fabric = FALSE
   OR product_id IN (SELECT id FROM products WHERE catalog_kind = 'SERVICE')
   OR UPPER(COALESCE(product_code_snapshot, '')) LIKE 'REP%';

UPDATE products
SET catalog_kind = 'SERVICE'
WHERE UPPER(product_code) LIKE 'REP%'
   OR UPPER(product_type) LIKE 'REPARACION%';
"""

DOWNGRADE_SQL = """
ALTER TABLE quote_blinds
  DROP COLUMN IF EXISTS custom_description,
  DROP COLUMN IF EXISTS is_service_item;
"""


def upgrade() -> None:
    op.execute(UPGRADE_SQL)


def downgrade() -> None:
    op.execute(DOWNGRADE_SQL)
