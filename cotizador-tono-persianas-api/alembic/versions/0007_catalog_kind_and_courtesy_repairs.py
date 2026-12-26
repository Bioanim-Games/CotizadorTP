"""Separate Final Products vs Repair Services (catalog_kind), optional fabric on repairs, and courtesy ($0) pricing.

Revision ID: 0007_catalog_kind_and_courtesy
Revises: 0006_auth_vault_2fa_and_recovery
Create Date: 2026-12-25
"""

from alembic import op

revision = "0007_catalog_kind_and_courtesy"
down_revision = "0006_auth_vault_2fa_and_recovery"
branch_labels = None
depends_on = None

UPGRADE_SQL = """
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS catalog_kind VARCHAR(16) NOT NULL DEFAULT 'PRODUCT';

UPDATE products
SET catalog_kind = 'SERVICE'
WHERE UPPER(product_code) LIKE 'REPT%'
   OR UPPER(product_type) LIKE 'REPARACION%';

ALTER TABLE bom_templates
  ADD COLUMN IF NOT EXISTS catalog_kind VARCHAR(16) NOT NULL DEFAULT 'PRODUCT';

UPDATE bom_templates
SET catalog_kind = 'SERVICE'
WHERE UPPER(code) LIKE 'TMP-REP%'
   OR LOWER(name) LIKE 'reparaci%';

ALTER TABLE quote_blinds
  ALTER COLUMN material_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS include_fabric BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS is_courtesy BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE quote_service_items
  ADD COLUMN IF NOT EXISTS is_courtesy BOOLEAN NOT NULL DEFAULT FALSE;
"""

DOWNGRADE_SQL = """
ALTER TABLE quote_service_items
  DROP COLUMN IF EXISTS is_courtesy;

ALTER TABLE quote_blinds
  DROP COLUMN IF EXISTS is_courtesy,
  DROP COLUMN IF EXISTS include_fabric;

ALTER TABLE bom_templates
  DROP COLUMN IF EXISTS catalog_kind;

ALTER TABLE products
  DROP COLUMN IF EXISTS catalog_kind;
"""


def upgrade() -> None:
    op.execute(UPGRADE_SQL)


def downgrade() -> None:
    op.execute(DOWNGRADE_SQL)
