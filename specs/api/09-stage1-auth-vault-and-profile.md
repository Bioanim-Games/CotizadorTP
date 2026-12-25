# Especificación API 09 — Etapa 1: Base de Seguridad en BD, Login en Transición, Bóveda Oculta y Mi Perfil (`Toño Persianas`)

## Objetivo
Preparar la arquitectura completa de seguridad en BD (válida para Etapas 1, 2 y 3 sin nuevas migraciones), reemplazar los accesos rápidos en UI por autenticación contra BD en modo transición (`AUTH_ENFORCE_PASSWORDS=false` en Etapa 1), implementar la **Bóveda Oculta** protegida por **Llave Maestra hasheada en BD** y habilitar el cambio de contraseña propia desde **Mi Perfil**.

---

## Esquema de Base de Datos (`0006_auth_vault_2fa_and_recovery.py` + actualización SQLite)
- `user_profiles`: `password_hash`, `must_change_password`, `password_updated_at`, `totp_secret`, `totp_enabled`, `backup_codes_hashes`, `failed_login_attempts`, `locked_until`, `last_login_at`.
- `system_security_config` (singleton `id=1`): `vault_password_hash`, `jwt_signing_secret`, `vault_failed_attempts`, `vault_locked_until`, `updated_at`.
- `password_reset_tokens`: `id`, `user_id`, `code_hash`, `expires_at`, `used_at`, `issued_by_source`, `created_at`.
- `security_audit_logs`: `id`, `event_type`, `actor_user_id`, `target_user_id`, `details_json`, `created_at`.

---

## Seguridad y Criptografía (`security_crypto.py`)
- Hashing `scrypt` (`n=16384, r=8, p=1, dklen=32`) + salt aleatorio de 16 bytes + comparación en tiempo constante (`hmac.compare_digest`).
- Mínimos: contraseña de usuario ≥ 8 caracteres; Llave Maestra de Bóveda ≥ 10 caracteres.
- JWT HS256 (`PyJWT`):
  - Sesión de usuario (`typ="access"`, 12 horas).
  - Sesión de Bóveda (`typ="vault"`, 15 minutos, encabezado `X-Vault-Token`).
- Fuerza bruta: 5 intentos fallidos → bloqueo temporal de 15 minutos tanto en login estricto como en desbloqueo de Bóveda.

---

## Endpoints
### Autenticación y Perfil (`routers/auth.py`)
- `GET /api/v1/auth/status` (pública): `{ auth_enforce_passwords, totp_feature_enabled, has_users }`.
- `POST /api/v1/auth/login` (pública): en Etapa 1 (`auth_enforce_passwords=false`) permite entrar sin contraseña vinculando el `Dueño` activo en BD si el correo está vacío o el usuario activo correspondiente al correo ingresado; en Etapa 2 (`auth_enforce_passwords=true`) exige correo + contraseña `scrypt`.
- `POST /api/v1/auth/change-password` (autenticada, cualquier rol): valida contraseña actual si el usuario ya tiene `password_hash`, guarda nuevo hash `scrypt` y limpia `must_change_password`.

### Bóveda Oculta (`routers/vault.py`)
- `GET /api/v1/vault/status` (pública, sin datos de usuarios).
- `POST /api/v1/vault/setup` (pública únicamente mientras `vault_password_hash` sea `NULL`; `409` después).
- `POST /api/v1/vault/unlock` (`mode="master"` con Llave Maestra en BD o `mode="owner"` con Bearer de `Dueño`; `403` para `admin`/`operator`).
- Protegidos por `X-Vault-Token`:
  - `GET /api/v1/vault/users`, `POST /api/v1/vault/users`, `PATCH /api/v1/vault/users/{id}` (protege al último Dueño activo), `POST /api/v1/vault/users/{id}/unlock`, `POST /api/v1/vault/rotate-master-password`, `GET /api/v1/vault/audit-logs`.

### CLI (`src/api/cli.py`)
- `uv run python -m api.cli setup-vault` para inicializar/rotar la Llave Maestra en BD y crear/actualizar el Dueño inicial sin secretos en Git.
