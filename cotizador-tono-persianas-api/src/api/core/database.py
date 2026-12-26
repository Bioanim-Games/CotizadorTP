"""SQLAlchemy database setup, portable types, and DB-level constraint helpers."""

from collections.abc import Generator
from typing import Any

from sqlalchemy import JSON, create_engine, event, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from api.core.config import get_settings

JSONBVariant = JSON().with_variant(JSONB, "postgresql")


class Base(DeclarativeBase):
    pass


def _configure_sqlite_pragmas(dbapi_connection: Any, _connection_record: Any) -> None:
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


def create_db_engine(database_url: str | None = None) -> Engine:
    url = database_url or get_settings().database_url
    connect_args: dict[str, Any] = {}
    if url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
    engine = create_engine(url, connect_args=connect_args, future=True)
    if url.startswith("sqlite"):
        event.listen(engine, "connect", _configure_sqlite_pragmas)
    return engine


engine = create_db_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _rebuild_sqlite_quote_bom_items_if_needed(conn: Any) -> None:
    """Ensure SQLite quote_bom_items allows NULL material_id + custom/manual columns."""
    info = conn.execute(text("PRAGMA table_info(quote_bom_items)")).fetchall()
    if not info:
        return
    cols = {row[1]: row for row in info}
    mat_notnull = cols.get("material_id", (None, None, None, 0))[3] == 1
    if not mat_notnull:
        _ensure_sqlite_column(conn, "quote_bom_items", "is_custom_item", "BOOLEAN NOT NULL DEFAULT 0")
        _ensure_sqlite_column(conn, "quote_bom_items", "manual_unit_price", "NUMERIC(12, 4)")
        return

    has_custom = "is_custom_item" in cols
    has_manual = "manual_unit_price" in cols
    conn.execute(text("PRAGMA foreign_keys=OFF"))
    conn.execute(
        text(
            """
            CREATE TABLE quote_bom_items_v2 (
                id CHAR(32) NOT NULL PRIMARY KEY,
                quote_id CHAR(32) NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
                quote_blind_id CHAR(32) NOT NULL REFERENCES quote_blinds(id) ON DELETE CASCADE,
                material_id CHAR(32) REFERENCES materials(id),
                is_custom_item BOOLEAN NOT NULL DEFAULT 0,
                internal_code_snapshot VARCHAR(32) NOT NULL,
                material_name_snapshot TEXT NOT NULL,
                quantity NUMERIC(10, 4) NOT NULL,
                unit_of_measure VARCHAR(20) NOT NULL,
                unit_price_snapshot NUMERIC(12, 4) NOT NULL,
                manual_unit_price NUMERIC(12, 4),
                stale_price_warning BOOLEAN NOT NULL DEFAULT 0,
                line_cost NUMERIC(12, 2) NOT NULL,
                is_manual_edit BOOLEAN NOT NULL DEFAULT 0,
                override_reason TEXT
            )
            """
        )
    )
    custom_expr = "is_custom_item" if has_custom else "0"
    manual_expr = "manual_unit_price" if has_manual else "NULL"
    conn.execute(
        text(
            f"""
            INSERT INTO quote_bom_items_v2 (
                id, quote_id, quote_blind_id, material_id, is_custom_item,
                internal_code_snapshot, material_name_snapshot, quantity,
                unit_of_measure, unit_price_snapshot, manual_unit_price,
                stale_price_warning, line_cost, is_manual_edit, override_reason
            )
            SELECT
                id, quote_id, quote_blind_id, material_id, {custom_expr},
                internal_code_snapshot, material_name_snapshot, quantity,
                unit_of_measure, unit_price_snapshot, {manual_expr},
                stale_price_warning, line_cost, is_manual_edit, override_reason
            FROM quote_bom_items
            """
        )
    )
    conn.execute(text("DROP TABLE quote_bom_items"))
    conn.execute(text("ALTER TABLE quote_bom_items_v2 RENAME TO quote_bom_items"))
    conn.execute(text("CREATE INDEX IF NOT EXISTS ix_quote_bom_items_quote_id ON quote_bom_items(quote_id)"))
    conn.execute(
        text("CREATE INDEX IF NOT EXISTS ix_quote_bom_items_quote_blind_id ON quote_bom_items(quote_blind_id)")
    )
    conn.execute(text("PRAGMA foreign_keys=ON"))


def _rebuild_sqlite_purchase_records_if_needed(conn: Any) -> None:
    """Ensure SQLite purchase_records allows NULL material_id + tool_id/item_kind/description."""
    info = conn.execute(text("PRAGMA table_info(purchase_records)")).fetchall()
    if not info:
        return
    cols = {row[1]: row for row in info}
    mat_notnull = cols.get("material_id", (None, None, None, 0))[3] == 1
    if not mat_notnull:
        _ensure_sqlite_column(conn, "purchase_records", "item_kind", "VARCHAR(16) NOT NULL DEFAULT 'MATERIAL'")
        _ensure_sqlite_column(conn, "purchase_records", "tool_id", "CHAR(32)")
        _ensure_sqlite_column(conn, "purchase_records", "item_description_snapshot", "TEXT")
        return

    has_kind = "item_kind" in cols
    has_tool = "tool_id" in cols
    has_desc = "item_description_snapshot" in cols
    conn.execute(text("PRAGMA foreign_keys=OFF"))
    conn.execute(
        text(
            """
            CREATE TABLE purchase_records_v2 (
                id CHAR(32) NOT NULL PRIMARY KEY,
                item_kind VARCHAR(16) NOT NULL DEFAULT 'MATERIAL',
                material_id CHAR(32) REFERENCES materials(id),
                tool_id CHAR(32) REFERENCES tools(id),
                internal_code_snapshot VARCHAR(32) NOT NULL,
                item_description_snapshot TEXT,
                supplier_name TEXT NOT NULL,
                quantity NUMERIC(12, 3) NOT NULL,
                unit_price_sin_iva NUMERIC(12, 4) NOT NULL,
                unit_price_con_iva NUMERIC(12, 4),
                base_unit_price NUMERIC(12, 4) NOT NULL,
                currency_code VARCHAR(3) NOT NULL DEFAULT 'MXN',
                purchased_at DATETIME NOT NULL,
                invoice_ref TEXT,
                notes TEXT,
                row_fingerprint VARCHAR(64) UNIQUE,
                recorded_by CHAR(32) NOT NULL REFERENCES user_profiles(id),
                created_at DATETIME NOT NULL
            )
            """
        )
    )
    kind_expr = "item_kind" if has_kind else "'MATERIAL'"
    tool_expr = "tool_id" if has_tool else "NULL"
    desc_expr = "item_description_snapshot" if has_desc else "NULL"
    conn.execute(
        text(
            f"""
            INSERT INTO purchase_records_v2 (
                id, item_kind, material_id, tool_id, internal_code_snapshot,
                item_description_snapshot, supplier_name, quantity, unit_price_sin_iva,
                unit_price_con_iva, base_unit_price, currency_code, purchased_at,
                invoice_ref, notes, row_fingerprint, recorded_by, created_at
            )
            SELECT
                id, {kind_expr}, material_id, {tool_expr}, internal_code_snapshot,
                {desc_expr}, supplier_name, quantity, unit_price_sin_iva,
                unit_price_con_iva, base_unit_price, currency_code, purchased_at,
                invoice_ref, notes, row_fingerprint, recorded_by, created_at
            FROM purchase_records
            """
        )
    )
    conn.execute(text("DROP TABLE purchase_records"))
    conn.execute(text("ALTER TABLE purchase_records_v2 RENAME TO purchase_records"))
    conn.execute(text("CREATE INDEX IF NOT EXISTS ix_purchase_records_material_id ON purchase_records(material_id)"))
    conn.execute(text("CREATE INDEX IF NOT EXISTS ix_purchase_records_tool_id ON purchase_records(tool_id)"))
    conn.execute(text("CREATE INDEX IF NOT EXISTS ix_purchase_records_purchased_at ON purchase_records(purchased_at)"))
    conn.execute(text("PRAGMA foreign_keys=ON"))


def install_sqlite_triggers_and_views(target_engine: Engine) -> None:
    """Install equivalent SQLite triggers & idempotent schema upgrades for local dev/pytest."""
    if not str(target_engine.url).startswith("sqlite"):
        return

    from api.core.sqlite_migrations import apply_sqlite_repairs_and_courtesy_migration
    from api.services.insumo_code_service import migrate_legacy_insumo_codes_sql

    with target_engine.begin() as conn:
        _ensure_sqlite_column(conn, "user_profiles", "operator_code", "VARCHAR(4) NOT NULL DEFAULT 'OP'")
        _ensure_sqlite_column(conn, "user_profiles", "password_hash", "TEXT")
        _ensure_sqlite_column(conn, "user_profiles", "must_change_password", "BOOLEAN NOT NULL DEFAULT 0")
        _ensure_sqlite_column(conn, "user_profiles", "password_updated_at", "DATETIME")
        _ensure_sqlite_column(conn, "user_profiles", "totp_secret", "TEXT")
        _ensure_sqlite_column(conn, "user_profiles", "totp_enabled", "BOOLEAN NOT NULL DEFAULT 0")
        _ensure_sqlite_column(conn, "user_profiles", "backup_codes_hashes", "JSON NOT NULL DEFAULT '[]'")
        _ensure_sqlite_column(conn, "user_profiles", "failed_login_attempts", "SMALLINT NOT NULL DEFAULT 0")
        _ensure_sqlite_column(conn, "user_profiles", "locked_until", "DATETIME")
        _ensure_sqlite_column(conn, "user_profiles", "last_login_at", "DATETIME")
        _ensure_sqlite_column(conn, "quotes", "client_address_snapshot", "TEXT")
        _ensure_sqlite_column(conn, "quotes", "client_phone_snapshot", "VARCHAR(40)")
        _ensure_sqlite_column(conn, "quotes", "is_folio_finalized", "BOOLEAN NOT NULL DEFAULT 0")
        _ensure_sqlite_column(conn, "quotes", "owner_user_id", "CHAR(32)")
        _ensure_sqlite_column(conn, "quotes", "cancelled_from_status", "VARCHAR(20)")
        conn.execute(text("UPDATE quotes SET owner_user_id = created_by WHERE owner_user_id IS NULL"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_quotes_owner_user_id ON quotes(owner_user_id)"))

        _ensure_sqlite_column(conn, "materials", "product_id", "CHAR(32)")
        _ensure_sqlite_column(conn, "materials", "roll_width_cm", "NUMERIC(7, 2)")
        _ensure_sqlite_column(conn, "materials", "supplier_name", "TEXT")
        _ensure_sqlite_column(conn, "quote_blinds", "product_id", "CHAR(32)")
        _ensure_sqlite_column(conn, "quote_blinds", "product_code_snapshot", "VARCHAR(32)")
        _ensure_sqlite_column(conn, "quote_blinds", "manual_material_override", "BOOLEAN NOT NULL DEFAULT 0")
        _ensure_sqlite_column(
            conn,
            "business_settings",
            "default_visit_service",
            """JSON NOT NULL DEFAULT '{"code": "VZ", "description": "VISITA PARA INSTALACIÓN (ZONA METROPOLITANA GDL)", "unit_price": 200.0, "auto_add": true}'""",
        )
        _rebuild_sqlite_quote_bom_items_if_needed(conn)
        _rebuild_sqlite_purchase_records_if_needed(conn)
        apply_sqlite_repairs_and_courtesy_migration(conn)
        migrate_legacy_insumo_codes_sql(conn)

    statements = [
        "DROP TRIGGER IF EXISTS trg_quotes_vendida_no_update;",
        """
        CREATE TRIGGER trg_quotes_vendida_no_update
        BEFORE UPDATE ON quotes
        WHEN OLD.status = 'VENDIDA' AND (
            NEW.status IS NOT OLD.status
            OR NEW.folio_display IS NOT OLD.folio_display
            OR NEW.client_name_snapshot IS NOT OLD.client_name_snapshot
            OR NEW.subtotal_amount IS NOT OLD.subtotal_amount
            OR NEW.discount_amount IS NOT OLD.discount_amount
            OR NEW.tax_amount IS NOT OLD.tax_amount
            OR NEW.total_amount IS NOT OLD.total_amount
            OR NEW.markup_multiplier IS NOT OLD.markup_multiplier
            OR NEW.observations IS NOT OLD.observations
            OR NEW.calculation_snapshot IS NOT OLD.calculation_snapshot
        )
        BEGIN
          SELECT RAISE(ABORT, 'La cotización está en estado VENDIDA y es de solo lectura.');
        END;
        """,
        """
        CREATE TRIGGER IF NOT EXISTS trg_quotes_vendida_no_delete
        BEFORE DELETE ON quotes
        WHEN OLD.status = 'VENDIDA'
        BEGIN
          SELECT RAISE(ABORT, 'La cotización está en estado VENDIDA y es de solo lectura.');
        END;
        """,
        """
        CREATE TRIGGER IF NOT EXISTS trg_blinds_vendida_no_insert
        BEFORE INSERT ON quote_blinds
        WHEN (SELECT status FROM quotes WHERE id = NEW.quote_id) = 'VENDIDA'
        BEGIN
          SELECT RAISE(ABORT, 'No se pueden modificar elementos de una cotización VENDIDA.');
        END;
        """,
        """
        CREATE TRIGGER IF NOT EXISTS trg_blinds_vendida_no_update
        BEFORE UPDATE ON quote_blinds
        WHEN (SELECT status FROM quotes WHERE id = OLD.quote_id) = 'VENDIDA'
        BEGIN
          SELECT RAISE(ABORT, 'No se pueden modificar elementos de una cotización VENDIDA.');
        END;
        """,
        """
        CREATE TRIGGER IF NOT EXISTS trg_blinds_vendida_no_delete
        BEFORE DELETE ON quote_blinds
        WHEN (SELECT status FROM quotes WHERE id = OLD.quote_id) = 'VENDIDA'
        BEGIN
          SELECT RAISE(ABORT, 'No se pueden modificar elementos de una cotización VENDIDA.');
        END;
        """,
        """
        CREATE TRIGGER IF NOT EXISTS trg_bom_vendida_no_update
        BEFORE UPDATE ON quote_bom_items
        WHEN (SELECT status FROM quotes WHERE id = OLD.quote_id) = 'VENDIDA'
        BEGIN
          SELECT RAISE(ABORT, 'No se pueden modificar insumos de una cotización VENDIDA.');
        END;
        """,
        """
        CREATE TRIGGER IF NOT EXISTS trg_bom_vendida_no_delete
        BEFORE DELETE ON quote_bom_items
        WHEN (SELECT status FROM quotes WHERE id = OLD.quote_id) = 'VENDIDA'
        BEGIN
          SELECT RAISE(ABORT, 'No se pueden modificar insumos de una cotización VENDIDA.');
        END;
        """,
    ]
    with target_engine.begin() as conn:
        for stmt in statements:
            conn.execute(text(stmt))


def _ensure_sqlite_column(conn: Any, table: str, column: str, ddl: str) -> None:
    cols = {row[1] for row in conn.execute(text(f"PRAGMA table_info({table})")).fetchall()}
    if cols and column not in cols:
        conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}"))
