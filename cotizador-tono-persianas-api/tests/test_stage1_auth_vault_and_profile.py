"""Stage 1 security tests: transition DB login, strict password mode, Hidden Vault, lockout, user CRUD, and Profile password change."""

from fastapi.testclient import TestClient
import pytest

from api.core.config import get_settings


def test_stage1_transition_login_attaches_db_owner_and_jwt_works(client: TestClient) -> None:
    status = client.get("/api/v1/auth/status")
    assert status.status_code == 200
    assert status.json()["auth_enforce_passwords"] is False
    assert status.json()["totp_feature_enabled"] is False

    # Clicking Iniciar sesion with blank fields attaches primary active Dueño from DB
    login_res = client.post("/api/v1/auth/login", json={"email": "", "password": ""})
    assert login_res.status_code == 200, login_res.text
    body = login_res.json()
    assert body["transition_mode"] is True
    assert body["user"]["role"] == "owner"
    assert body["user"]["has_password"] is False
    token = body["access_token"]

    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["id"] == body["user"]["id"]


def test_vault_setup_unlock_lockout_user_crud_and_rotation(client: TestClient) -> None:
    # Unconfigured vault leaks zero user data and rejects unauthorized /users
    st = client.get("/api/v1/vault/status")
    assert st.status_code == 200
    assert st.json() == {"configured": False, "is_locked": False, "locked_until": None}
    assert client.get("/api/v1/vault/users").status_code == 401

    # Short master password rejected
    assert client.post("/api/v1/vault/setup", json={"master_password": "short"}).status_code == 400

    # One-time setup succeeds and issues RAM vault token
    setup = client.post("/api/v1/vault/setup", json={"master_password": "MiLlaveMaestra#2026"})
    assert setup.status_code == 201, setup.text
    vault_token = setup.json()["vault_token"]
    assert setup.json()["actor_source"] == "MASTER_PASSWORD"

    # Second setup is blocked forever
    again = client.post("/api/v1/vault/setup", json={"master_password": "OtraLlaveMaestra#2026"})
    assert again.status_code == 409

    # Create Dueño, Admin, and Operator inside Vault
    v_hdr = {"X-Vault-Token": vault_token}
    owner_u = client.post(
        "/api/v1/vault/users",
        headers=v_hdr,
        json={
            "email": "tono@tonopersianas.mx",
            "full_name": "Toño Dueño",
            "role": "owner",
            "operator_code": "tp",
            "password": "OwnerPassword123",
        },
    )
    assert owner_u.status_code == 201, owner_u.text
    owner_data = owner_u.json()
    assert owner_data["operator_code"] == "TP"
    assert owner_data["has_password"] is True

    op_u = client.post(
        "/api/v1/vault/users",
        headers=v_hdr,
        json={
            "email": "carlos@tonopersianas.mx",
            "full_name": "Carlos Operador",
            "role": "operator",
            "operator_code": "co",
            "password": "OperatorPass123",
            "must_change_password": True,
        },
    )
    assert op_u.status_code == 201, op_u.text
    op_data = op_u.json()
    assert op_data["must_change_password"] is True

    # Duplicate email rejected
    dup = client.post(
        "/api/v1/vault/users",
        headers=v_hdr,
        json={
            "email": "CARLOS@tonopersianas.mx",
            "full_name": "Otro",
            "role": "admin",
            "operator_code": "ot",
            "password": "AdminPassword123",
        },
    )
    assert dup.status_code == 409

    # Last active owner cannot be deactivated or demoted
    demote_last = client.patch(
        f"/api/v1/vault/users/{owner_data['id']}",
        headers=v_hdr,
        json={"is_active": False},
    )
    assert demote_last.status_code == 409

    # Rotate master password and verify old password fails while new succeeds
    rot = client.post(
        "/api/v1/vault/rotate-master-password",
        headers=v_hdr,
        json={
            "current_master_password": "MiLlaveMaestra#2026",
            "new_master_password": "NuevaLlaveMaestra#2026",
        },
    )
    assert rot.status_code == 200
    assert (
        client.post(
            "/api/v1/vault/unlock",
            json={"mode": "master", "master_password": "MiLlaveMaestra#2026"},
        ).status_code
        == 401
    )
    reopen = client.post(
        "/api/v1/vault/unlock",
        json={"mode": "master", "master_password": "NuevaLlaveMaestra#2026"},
    )
    assert reopen.status_code == 200

    # Audit log recorded all vault operations
    logs = client.get("/api/v1/vault/audit-logs", headers=v_hdr)
    assert logs.status_code == 200
    events = {row["event_type"] for row in logs.json()}
    assert {"VAULT_INITIALIZED", "VAULT_USER_CREATED", "VAULT_MASTER_PASSWORD_ROTATED"} <= events

    # 5 failed master unlock attempts trigger 15-minute lockout (429)
    for _ in range(5):
        r = client.post("/api/v1/vault/unlock", json={"mode": "master", "master_password": "WrongPassword999"})
        assert r.status_code == 401
    locked_res = client.post(
        "/api/v1/vault/unlock",
        json={"mode": "master", "master_password": "NuevaLlaveMaestra#2026"},
    )
    assert locked_res.status_code == 429
    assert client.get("/api/v1/vault/status").json()["is_locked"] is True


def test_profile_change_password_and_stage2_strict_login_ready(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    setup = client.post("/api/v1/vault/setup", json={"master_password": "MasterVaultKey#2026"})
    v_hdr = {"X-Vault-Token": setup.json()["vault_token"]}
    created = client.post(
        "/api/v1/vault/users",
        headers=v_hdr,
        json={
            "email": "ana@tonopersianas.mx",
            "full_name": "Ana Admin",
            "role": "admin",
            "operator_code": "AA",
            "password": "InitialPassword123",
            "must_change_password": True,
        },
    ).json()

    # Transition login by email attaches Ana from DB
    login = client.post("/api/v1/auth/login", json={"email": "ana@tonopersianas.mx", "password": ""})
    assert login.status_code == 200
    ana_hdr = {"Authorization": f"Bearer {login.json()['access_token']}"}

    # Admin cannot unlock Vault in owner mode (403)
    assert (
        client.post("/api/v1/vault/unlock", headers=ana_hdr, json={"mode": "owner"}).status_code == 403
    )

    # Profile password change validates current password
    bad_chg = client.post(
        "/api/v1/auth/change-password",
        headers=ana_hdr,
        json={"current_password": "WrongPassword", "new_password": "NewStrongPassword9"},
    )
    assert bad_chg.status_code == 401

    ok_chg = client.post(
        "/api/v1/auth/change-password",
        headers=ana_hdr,
        json={"current_password": "InitialPassword123", "new_password": "NewStrongPassword9"},
    )
    assert ok_chg.status_code == 200
    assert ok_chg.json()["has_password"] is True
    assert ok_chg.json()["must_change_password"] is False

    # Flipping AUTH_ENFORCE_PASSWORDS=true enforces strict password verification immediately (Stage 2 ready)
    monkeypatch.setenv("AUTH_ENFORCE_PASSWORDS", "true")
    get_settings.cache_clear()

    assert client.post("/api/v1/auth/login", json={"email": "", "password": ""}).status_code == 400
    assert (
        client.post(
            "/api/v1/auth/login",
            json={"email": created["email"], "password": "InitialPassword123"},
        ).status_code
        == 401
    )
    strict_ok = client.post(
        "/api/v1/auth/login",
        json={"email": created["email"], "password": "NewStrongPassword9"},
    )
    assert strict_ok.status_code == 200
    assert strict_ok.json()["transition_mode"] is False
