"""Phase 2B: suppliers catalog, code_change_logs, tool purchases, and extended tool statuses.

Revision ID: 0005_phase2b_suppliers_tools
Revises: 0004_phase2_ownership_catalog
Create Date: 2026-12-25
"""

from alembic import op

revision = "0005_phase2b_suppliers_tools"
down_revision = "0004_phase2_ownership_catalog"
branch_labels = None
depends_on = None

UPGRADE_SQL = """
CREATE TABLE IF NOT EXISTS suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(8) NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  phone TEXT,
  email TEXT,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS code_change_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type VARCHAR(20) NOT NULL,
  entity_id UUID NOT NULL,
  old_code VARCHAR(64) NOT NULL,
  new_code VARCHAR(64) NOT NULL,
  reason TEXT,
  changed_by UUID REFERENCES user_profiles(id),
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_code_change_old_code ON code_change_logs(old_code);
CREATE INDEX IF NOT EXISTS idx_code_change_entity ON code_change_logs(entity_type, entity_id);

ALTER TYPE tool_status ADD VALUE IF NOT EXISTS 'FUNCTIONAL';
ALTER TYPE tool_status ADD VALUE IF NOT EXISTS 'MAINTENANCE_CLOSE';
ALTER TYPE tool_status ADD VALUE IF NOT EXISTS 'MAINTENANCE_NEEDED';
ALTER TYPE tool_status ADD VALUE IF NOT EXISTS 'MAINTENANCE_PAST_DUE';
ALTER TYPE tool_status ADD VALUE IF NOT EXISTS 'REPAIR_NEEDED';
ALTER TYPE tool_status ADD VALUE IF NOT EXISTS 'AT_REPAIR';
ALTER TYPE tool_status ADD VALUE IF NOT EXISTS 'UNOPERATIONAL';
ALTER TYPE tool_status ADD VALUE IF NOT EXISTS 'SOLD';
ALTER TYPE tool_status ADD VALUE IF NOT EXISTS 'TRASHED';

ALTER TYPE tool_custody_action ADD VALUE IF NOT EXISTS 'STATUS_CHANGE';

ALTER TABLE purchase_records ADD COLUMN IF NOT EXISTS item_kind VARCHAR(16) NOT NULL DEFAULT 'MATERIAL';
ALTER TABLE purchase_records ALTER COLUMN material_id DROP NOT NULL;
ALTER TABLE purchase_records ADD COLUMN IF NOT EXISTS tool_id UUID REFERENCES tools(id);
ALTER TABLE purchase_records ADD COLUMN IF NOT EXISTS item_description_snapshot TEXT;
CREATE INDEX IF NOT EXISTS idx_purchases_tool_id ON purchase_records(tool_id);

UPDATE purchase_records pr
SET internal_code_snapshot = m.internal_code,
    item_description_snapshot = COALESCE(pr.item_description_snapshot, m.name)
FROM materials m
WHERE pr.material_id = m.id;
"""


def upgrade() -> None:
    op.execute(UPGRADE_SQL)


def downgrade() -> None:
    op.execute(
        """
        DROP INDEX IF EXISTS idx_purchases_tool_id;
        ALTER TABLE purchase_records DROP COLUMN IF EXISTS item_description_snapshot;
        ALTER TABLE purchase_records DROP COLUMN IF EXISTS tool_id;
        ALTER TABLE purchase_records DROP COLUMN IF EXISTS item_kind;
        DROP TABLE IF EXISTS code_change_logs;
        DROP TABLE IF EXISTS suppliers;
        """
    )
