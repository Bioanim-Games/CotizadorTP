# Especificación UI 06 — Etapa 1: Login sin Botones de Rol, Bóveda Oculta y Mi Perfil (`Toño Persianas`)

## Objetivo
1. Eliminar los 3 botones de acceso rápido (`Dueño`, `Admin`, `Operador`) de `LoginScreen.tsx`, dejando **Iniciar sesión** habilitado contra la API real (en Etapa 1 permite entrar con un clic vinculando al usuario de BD mientras `auth_enforce_passwords === false`).
2. Agregar la ruta oculta no listada (`/acceso-maestro-tp`, configurable por `VITE_VAULT_ROUTE`) para la **Bóveda Privada de Usuarios** con token solo en memoria RAM (sin `localStorage`), configuración inicial única de Llave Maestra, desbloqueo seguro, registro/edición de `Dueños`, `Admins` y `Operadores`, rotación de Llave Maestra y bitácora de auditoría.
3. Agregar la vista **`Mi Perfil`** (`/perfil`) accesible desde el encabezado para todos los roles (`Dueño`, `Administrador`, `Operador`) para actualizar su propia contraseña y mostrar la sección preparada de 2FA para Etapa 3.

---

## Archivos Afectados (`cotizador-tono-persianas-ui/`)
- `src/types/domain.ts`: extensión de `UserProfile` + tipos `AuthStatus`, `LoginResponse`, `VaultStatus`, `VaultUnlockResponse`, `VaultUser`, `VaultAuditLog`.
- `src/services/apiClient.ts`: métodos `getAuthStatus`, `login`, `changeMyPassword`.
- `src/services/vaultApiClient.ts`: cliente dedicado para `/api/v1/vault/*` usando `X-Vault-Token` en memoria RAM.
- `src/context/AuthContext.tsx`: autenticación real contra FastAPI (sin `loginDevRole` ni `DEV_FALLBACKS`), estado `authStatus` y `refreshUser()`.
- `src/features/auth/LoginScreen.tsx`: eliminación total de botones rápidos, aviso discreto de modo Etapa 1 y envío directo a `login(email, password)`.
- `src/hooks/useAppHistory.ts`, `src/components/layout/AppShell.tsx`, `src/App.tsx`: pestaña `/perfil` en encabezado + interceptación aislada de la ruta oculta de Bóveda fuera de menús y navegación normal.
- `src/features/profile/ProfilePage.tsx`: resumen de perfil, cambio de contraseña propia y tarjeta informativa de 2FA (Etapa 3).
- `src/features/vault/VaultPage.tsx` y `src/features/vault/VaultUserFormModal.tsx`: pantalla de candado neutral, setup único de Llave Maestra, CRUD de usuarios, rotación de Llave Maestra y auditoría reciente.
