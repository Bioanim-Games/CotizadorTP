# UI Spec 12 — Mejoras UX, Orden Estable, Auditoría y Ayuda en la Bóveda Privada

## 1. Contratos y API
- `VaultUser`: añade `updated_at?: string`.
- `vaultApiClient.listAuditLogs(vaultToken, targetUserId?)`: permite consultar la bitácora completa o filtrada por usuario.

## 2. Tabla de Usuarios (`VaultUsersTableSection.tsx`)
- Búsqueda instantánea por nombre, correo, código folio o rol + filtro `Todos | Habilitados | Deshabilitados`.
- Columna de fecha de alta (`created_at`).
- Badge explícito `Habilitado` (verde) / `Deshabilitado` (rojo suave).
- Botón directo `Deshabilitar` / `Habilitar` en cada fila no-Dueño; para `Dueño` (`owner`) muestra badge `Protegido` (nunca deshabilitable).
- Botón `Editar` siempre con estilo activo 100% opaco (nunca aplicar `opacity-60` a la fila ni a los botones de acciones).
- Botón `Historial` para filtrar la bitácora por ese usuario.
- Botón `Ordenar`: al abrir la página los Habilitados aparecen arriba; al deshabilitar/habilitar se mantiene la posición actual de las filas sin reordenar hasta pulsar `Ordenar`.

## 3. Bitácora en Español (`VaultAuditLogsPanel.tsx`)
- Etiquetas 100% en español (`Usuario registrado`, `Usuario habilitado`, `Usuario deshabilitado`, `Usuario editado`, etc.) mostrando el detalle `anterior → nuevo` de cada cambio y chip de filtro por usuario con fecha de alta.

## 4. Ayuda sin salir de `/acceso-maestro-tp`
- Tooltips `?` (`FieldHelpButton`) en secciones clave y formulario de usuario (`boveda_*` en `helpTexts.ts`).
- Botón `Ayuda` en el encabezado que abre `VaultHelpModal.tsx` sin cambiar la URL ni cerrar la sesión en RAM.
