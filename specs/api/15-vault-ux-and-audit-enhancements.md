# API Spec 15 — Mejoras de la Bóveda Privada (`/acceso-maestro-tp`)

## 1. Esquema (`VaultUserOut`)
- Añade `updated_at: datetime` junto a `created_at: datetime`.

## 2. Reglas de Negocio y Ordenamiento (`vault_service.py` + `vault_audit_helpers.py`)
- **`list_vault_users`**: ordena por `(0 if u.is_active else 1, role_order, full_name.lower())` (habilitados arriba al cargar la Bóveda).
- **Protección absoluta de `Dueño` (`UserRole.OWNER`)**:
  - Deshabilitar a cualquier usuario `owner` (aunque existan varios Dueños) responde HTTP `409 OWNER_CANNOT_BE_DISABLED`.
  - Cambiar el rol del último `owner` activo sigue bloqueado con HTTP `409 LAST_OWNER_PROTECTED`.
- **Auditoría estructurada**:
  - `VAULT_USER_CREATED`: registra `full_name`, `email`, `role`, `operator_code`, `is_active`, `actor_source`.
  - `update_vault_user`: construye `field_changes` con `{field, label, from, to}` por cada cambio real (sin exponer contraseñas). Emite `VAULT_USER_ENABLED` / `VAULT_USER_DISABLED` cuando cambia `is_active` y `VAULT_USER_UPDATED` cuando cambian otros campos.
- **`GET /api/v1/vault/audit-logs`**: soporta `target_user_id: UUID | None` y `limit: int = 100` (acotado a `1..200`).
