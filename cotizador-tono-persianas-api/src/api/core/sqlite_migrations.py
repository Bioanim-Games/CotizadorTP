"""Idempotent SQLite schema upgrades for catalog_kind, nullable quote_blinds.material_id, and courtesy flags."""

from typing import Any

from sqlalchemy import text


def _ensure_col(conn: Any, table: str, column: str, ddl: str) -> bool:
    cols = {row[1] for row in conn.execute(text(f"PRAGMA table_info({table})")).fetchall()}
    if cols and column not in cols:
        conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}"))
        return True
    return False


def _rebuild_sqlite_quote_blinds_if_needed(conn: Any) -> None:
    """Ensure SQLite quote_blinds allows NULL material_id + include_fabric & is_courtesy columns."""
    info = conn.execute(text("PRAGMA table_info(quote_blinds)")).fetchall()
    if not info:
        return
    cols = {row[1]: row for row in info}
    mat_notnull = cols.get("material_id", (None, None, None, 0))[3] == 1
    if not mat_notnull:
        _ensure_col(conn, "quote_blinds", "include_fabric", "BOOLEAN NOT NULL DEFAULT 1")
        _ensure_col(conn, "quote_blinds", "is_courtesy", "BOOLEAN NOT NULL DEFAULT 0")
        return

    has_inc = "include_fabric" in cols
    has_courtesy = "is_courtesy" in cols
    conn.execute(text("PRAGMA foreign_keys=OFF"))
    conn.execute(
        text(
            """
            CREATE TABLE quote_blinds_v2 (
                id CHAR(32) NOT NULL PRIMARY KEY,
                quote_id CHAR(32) NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
                sort_order SMALLINT NOT NULL DEFAULT 0,
                room_label TEXT,
                product_id CHAR(32) REFERENCES products(id),
                product_code_snapshot VARCHAR(32),
                material_id CHAR(32) REFERENCES materials(id),
                manual_material_override BOOLEAN NOT NULL DEFAULT 0,
                include_fabric BOOLEAN NOT NULL DEFAULT 1,
                is_courtesy BOOLEAN NOT NULL DEFAULT 0,
                internal_code_snapshot VARCHAR(32) NOT NULL,
                fabric_name_snapshot TEXT NOT NULL,
                width_cm NUMERIC(7, 2) NOT NULL,
                height_cm NUMERIC(7, 2) NOT NULL,
                clearance_top_cm NUMERIC(6, 2) NOT NULL DEFAULT 10.00,
                clearance_bottom_cm NUMERIC(6, 2) NOT NULL DEFAULT 10.00,
                clearance_left_cm NUMERIC(6, 2) NOT NULL DEFAULT 10.00,
                clearance_right_cm NUMERIC(6, 2) NOT NULL DEFAULT 10.00,
                clearance_overrides JSON NOT NULL DEFAULT '[]',
                tube_allowance_cm NUMERIC(6, 2) NOT NULL DEFAULT 30.00,
                effective_width_cm NUMERIC(7, 2) NOT NULL,
                effective_drop_cm NUMERIC(7, 2) NOT NULL,
                selected_roll_width_cm NUMERIC(7, 2) NOT NULL,
                is_rotated BOOLEAN NOT NULL DEFAULT 0,
                calculated_lienzos SMALLINT NOT NULL,
                applied_lienzos SMALLINT NOT NULL,
                lienzo_override_reason TEXT,
                fabric_linear_meters NUMERIC(10, 4) NOT NULL,
                fabric_unit_price_snapshot NUMERIC(12, 4) NOT NULL,
                stale_price_warning BOOLEAN NOT NULL DEFAULT 0,
                bom_template_id CHAR(32) REFERENCES bom_templates(id),
                fabric_cost NUMERIC(12, 2) NOT NULL,
                hardware_cost NUMERIC(12, 2) NOT NULL,
                unit_net_price NUMERIC(12, 2) NOT NULL,
                quantity SMALLINT NOT NULL DEFAULT 1,
                line_total_net NUMERIC(12, 2) NOT NULL,
                price_per_m2 NUMERIC(12, 2) NOT NULL,
                warnings JSON NOT NULL DEFAULT '[]'
            )
            """
        )
    )
    inc_expr = "include_fabric" if has_inc else "1"
    courtesy_expr = "is_courtesy" if has_courtesy else "0"
    conn.execute(
        text(
            f"""
            INSERT INTO quote_blinds_v2 (
                id, quote_id, sort_order, room_label, product_id, product_code_snapshot,
                material_id, manual_material_override, include_fabric, is_courtesy,
                internal_code_snapshot, fabric_name_snapshot, width_cm, height_cm,
                clearance_top_cm, clearance_bottom_cm, clearance_left_cm, clearance_right_cm,
                clearance_overrides, tube_allowance_cm, effective_width_cm, effective_drop_cm,
                selected_roll_width_cm, is_rotated, calculated_lienzos, applied_lienzos,
                lienzo_override_reason, fabric_linear_meters, fabric_unit_price_snapshot,
                stale_price_warning, bom_template_id, fabric_cost, hardware_cost,
                unit_net_price, quantity, line_total_net, price_per_m2, warnings
            )
            SELECT
                id, quote_id, sort_order, room_label, product_id, product_code_snapshot,
                material_id, manual_material_override, {inc_expr}, {courtesy_expr},
                internal_code_snapshot, fabric_name_snapshot, width_cm, height_cm,
                clearance_top_cm, clearance_bottom_cm, clearance_left_cm, clearance_right_cm,
                clearance_overrides, tube_allowance_cm, effective_width_cm, effective_drop_cm,
                selected_roll_width_cm, is_rotated, calculated_lienzos, applied_lienzos,
                lienzo_override_reason, fabric_linear_meters, fabric_unit_price_snapshot,
                stale_price_warning, bom_template_id, fabric_cost, hardware_cost,
                unit_net_price, quantity, line_total_net, price_per_m2, warnings
            FROM quote_blinds
            """
        )
    )
    conn.execute(text("DROP TABLE quote_blinds"))
    conn.execute(text("ALTER TABLE quote_blinds_v2 RENAME TO quote_blinds"))
    conn.execute(text("CREATE INDEX IF NOT EXISTS ix_quote_blinds_quote_id ON quote_blinds(quote_id)"))
    conn.execute(text("PRAGMA foreign_keys=ON"))


def apply_sqlite_repairs_and_courtesy_migration(conn: Any) -> None:
    """Add catalog_kind + backfill repairs, make quote_blinds.material_id nullable, and add courtesy flags."""
    added_prod_kind = _ensure_col(conn, "products", "catalog_kind", "VARCHAR(16) NOT NULL DEFAULT 'PRODUCT'")
    if added_prod_kind:
        conn.execute(
            text(
                """
                UPDATE products
                SET catalog_kind = 'SERVICE'
                WHERE UPPER(product_code) LIKE 'REP%'
                   OR UPPER(product_type) LIKE 'REPARACION%'
                """
            )
        )

    added_tpl_kind = _ensure_col(conn, "bom_templates", "catalog_kind", "VARCHAR(16) NOT NULL DEFAULT 'PRODUCT'")
    if added_tpl_kind:
        conn.execute(
            text(
                """
                UPDATE bom_templates
                SET catalog_kind = 'SERVICE'
                WHERE UPPER(code) LIKE 'TMP-REP%'
                   OR LOWER(name) LIKE 'reparaci%'
                """
            )
        )

    _rebuild_sqlite_quote_blinds_if_needed(conn)
    added_service_flag = _ensure_col(conn, "quote_blinds", "is_service_item", "BOOLEAN NOT NULL DEFAULT 0")
    _ensure_col(conn, "quote_blinds", "custom_description", "TEXT")
    if added_service_flag:
        conn.execute(
            text(
                """
                UPDATE quote_blinds
                SET is_service_item = 1
                WHERE include_fabric = 0
                   OR product_id IN (SELECT id FROM products WHERE catalog_kind = 'SERVICE')
                   OR UPPER(COALESCE(product_code_snapshot, '')) LIKE 'REP%'
                """
            )
        )
    _ensure_col(conn, "quote_service_items", "is_courtesy", "BOOLEAN NOT NULL DEFAULT 0")
