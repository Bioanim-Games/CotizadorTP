"""Stage 1 security schema: password hashes, vault master config, reset tokens, audit logs, and 2FA columns.

Revision ID: 0006_auth_vault_2fa_and_recovery
Revises: 0005_phase2b_suppliers_tools
Create Date: 2026-12-25
"""

from alembic import op

revision = "0006_auth_vault_2fa_and_recovery"
down_revision = "0005_phase2b_suppliers_tools"
branch_labels = None
depends_on = None

UPGRADE_SQL = """
ALTER TABLE user_profiles
  ADD COLUMN IF NOT EXISTS password_hash TEXT,
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS password_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS totp_secret TEXT,
  ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS backup_codes_hashes JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS failed_login_attempts SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS system_security_config (
  id SMALLINT PRIMARY KEY DEFAULT 1,
  vault_password_hash TEXT,
  jwt_signing_secret TEXT NOT NULL,
  vault_failed_attempts SMALLINT NOT NULL DEFAULT 0,
  vault_locked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  issued_by_source VARCHAR(16) NOT NULL DEFAULT 'VAULT',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_password_reset_tokens_user_id ON password_reset_tokens(user_id);

CREATE TABLE IF NOT EXISTS security_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type VARCHAR(48) NOT NULL,
  actor_user_id UUID REFERENCES user_profiles(id),
  target_user_id UUID REFERENCES user_profiles(id),
  details_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_security_audit_logs_event_type ON security_audit_logs(event_type);
CREATE INDEX IF NOT EXISTS ix_security_audit_logs_created_at ON security_audit_logs(created_at DESC);
"""

DOWNGRADE_SQL = """
DROP TABLE IF EXISTS security_audit_logs;
DROP TABLE IF EXISTS password_reset_tokens;
DROP TABLE IF EXISTS system_security_config;
ALTER TABLE user_profiles
  DROP COLUMN IF EXISTS last_login_at,
  DROP COLUMN IF EXISTS locked_until,
  DROP COLUMN IF EXISTS failed_login_attempts,
  DROP COLUMN IF EXISTS backup_codes_hashes,
  DROP COLUMN IF EXISTS totp_enabled,
  DROP COLUMN IF EXISTS totp_secret,
  DROP COLUMN IF EXISTS password_updated_at,
  DROP COLUMN IF EXISTS must_change_password,
  DROP COLUMN IF EXISTS password_hash;
"""


def upgrade() -> None:
    op.execute(UPGRADE_SQL)


def downgrade() -> None:
    op.execute(DOWNGRADE_SQL)
