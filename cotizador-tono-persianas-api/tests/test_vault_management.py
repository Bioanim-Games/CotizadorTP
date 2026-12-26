"""Tests for Hidden Vault UX enhancements: owner disable block, enabled-first sort, detailed audit diffs, and user log filtering."""

from fastapi.testclient import TestClient


def _setup_vault(client: TestClient) -> dict[str, str]:
    res = client.post("/api/v1/vault/setup", json={"master_password": "LlaveMaestraSegura#2026"})
    assert res.status_code == 201, res.text
    return {"X-Vault-Token": res.json()["vault_token"]}


def test_owner_can_never_be_disabled_even_with_multiple_owners(client: TestClient) -> None:
    hdr = _setup_vault(client)
    o1 = client.post(
        "/api/v1/vault/users",
        headers=hdr,
        json={
            "email": "dueno1@tonopersianas.mx",
            "full_name": "Dueño Uno",
            "role": "owner",
            "operator_code": "D1",
            "password": "Password1234",
        },
    ).json()
    o2 = client.post(
        "/api/v1/vault/users",
        headers=hdr,
        json={
            "email": "dueno2@tonopersianas.mx",
            "full_name": "Dueño Dos",
            "role": "owner",
            "operator_code": "D2",
            "password": "Password1234",
        },
    ).json()

    # Even with 2 active owners, disabling ANY owner is strictly blocked (409 OWNER_CANNOT_BE_DISABLED)
    res = client.patch(f"/api/v1/vault/users/{o2['id']}", headers=hdr, json={"is_active": False})
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "OWNER_CANNOT_BE_DISABLED"
    assert o1["updated_at"] is not None


def test_vault_enabled_first_sort_and_detailed_audit_events(client: TestClient) -> None:
    hdr = _setup_vault(client)
    admin = client.post(
        "/api/v1/vault/users",
        headers=hdr,
        json={
            "email": "admin.boveda@tonopersianas.mx",
            "full_name": "Ana Admin",
            "role": "admin",
            "operator_code": "AA",
            "password": "AdminPassword123",
        },
    ).json()
    op = client.post(
        "/api/v1/vault/users",
        headers=hdr,
        json={
            "email": "op.boveda@tonopersianas.mx",
            "full_name": "Beto Operador",
            "role": "operator",
            "operator_code": "BO",
            "password": "OperPassword123",
        },
    ).json()

    # Disable admin -> emits VAULT_USER_DISABLED and pushes admin below enabled users on fresh list
    dis = client.patch(f"/api/v1/vault/users/{admin['id']}", headers=hdr, json={"is_active": False})
    assert dis.status_code == 200
    assert dis.json()["is_active"] is False

    users = client.get("/api/v1/vault/users", headers=hdr).json()
    active_flags = [u["is_active"] for u in users]
    # All enabled users appear strictly before any disabled user
    first_disabled = active_flags.index(False)
    assert all(flag is True for flag in active_flags[:first_disabled])
    assert all(flag is False for flag in active_flags[first_disabled:])

    # Re-enable admin -> emits VAULT_USER_ENABLED
    en = client.patch(f"/api/v1/vault/users/{admin['id']}", headers=hdr, json={"is_active": True})
    assert en.status_code == 200
    assert en.json()["is_active"] is True

    # Edit operator name and role -> emits VAULT_USER_UPDATED with structured before/after field_changes
    upd = client.patch(
        f"/api/v1/vault/users/{op['id']}",
        headers=hdr,
        json={"full_name": "Beto Supervisor", "role": "admin"},
    )
    assert upd.status_code == 200

    # Filter audit logs strictly for admin -> has CREATED, DISABLED, ENABLED
    admin_logs = client.get(
        f"/api/v1/vault/audit-logs?target_user_id={admin['id']}", headers=hdr
    ).json()
    admin_events = [row["event_type"] for row in admin_logs]
    assert "VAULT_USER_DISABLED" in admin_events
    assert "VAULT_USER_ENABLED" in admin_events
    assert "VAULT_USER_CREATED" in admin_events
    assert all(row["target_user_id"] == admin["id"] for row in admin_logs)

    # Filter audit logs strictly for operator -> contains before/after field_changes
    op_logs = client.get(
        f"/api/v1/vault/audit-logs?target_user_id={op['id']}", headers=hdr
    ).json()
    upd_log = next(row for row in op_logs if row["event_type"] == "VAULT_USER_UPDATED")
    changes = upd_log["details_json"]["field_changes"]
    assert {"field": "full_name", "label": "Nombre", "from": "Beto Operador", "to": "Beto Supervisor"} in changes
    assert {"field": "role", "label": "Rol", "from": "Operador", "to": "Administrador"} in changes
