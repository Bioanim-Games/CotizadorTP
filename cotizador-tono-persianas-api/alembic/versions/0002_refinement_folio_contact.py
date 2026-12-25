"""Add operator_code, quote client address/phone, deferred folio flag, and default visit service.

Revision ID: 0002_refinement_folio_contact
Revises: 0001_initial_schema
Create Date: 2026-12-24
"""

from alembic import op

revision = "0002_refinement_folio_contact"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None

UPGRADE_SQL = """
ALTER TABLE user_profiles
  ADD COLUMN IF NOT EXISTS operator_code VARCHAR(4) NOT NULL DEFAULT 'OP';

ALTER TABLE quotes
  ADD COLUMN IF NOT EXISTS client_address_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS client_phone_snapshot VARCHAR(40),
  ADD COLUMN IF NOT EXISTS is_folio_finalized BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE business_settings
  ADD COLUMN IF NOT EXISTS default_visit_service JSONB NOT NULL DEFAULT
    '{"code": "VZ", "description": "VISITA PARA INSTALACIÓN (ZONA METROPOLITANA GDL)", "unit_price": 200.00, "auto_add": true}'::jsonb;
"""

DOWNGRADE_SQL = """
ALTER TABLE business_settings DROP COLUMN IF EXISTS default_visit_service;
ALTER TABLE quotes
  DROP COLUMN IF EXISTS is_folio_finalized,
  DROP COLUMN IF EXISTS client_phone_snapshot,
  DROP COLUMN IF EXISTS client_address_snapshot;
ALTER TABLE user_profiles DROP COLUMN IF EXISTS operator_code;
"""


def upgrade() -> None:
    op.execute(UPGRADE_SQL)


def downgrade() -> None:
    op.execute(DOWNGRADE_SQL)
