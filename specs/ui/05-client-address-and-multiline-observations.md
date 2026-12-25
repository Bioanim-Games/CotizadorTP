# Especificación UI 05 — Dirección del Cliente y Observaciones Multilínea Editables (`Toño Persianas`)

## Objetivo
Sincronizar 1:1 los datos del cliente y las observaciones de obra entre **Paso 2 (Cliente)**, **Paso 4 (Vista Cliente)** y el **PDF Offline (`jsPDF`)**:
1. Mostrar `NOMBRE, DIRECCIÓN` en la barra `CLIENTE` cuando exista dirección (y solo `NOMBRE` sin coma cuando esté vacía).
2. Convertir **Observaciones de obra** en **Paso 2** en un `<textarea>` multilínea editable donde presionar **Enter** añade otra observación sin botón obligatorio, precargado con `default_observations` en borradores nuevos y reflejado 1:1 en Vista Cliente y PDF offline.

---

## Contratos y Reglas

### 1. Utilidades (`src/domain/folioUtils.ts`)
- `getDefaultObservationsText(bundle: SyncBundle | null): string`:
  - `(bundle?.settings.default_observations ?? []).map((s) => s.trim()).filter(Boolean).join("\n")`
- `parseObservationLines(observations: string | null | undefined): string[]`:
  - `(observations ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean)`
- `formatClientHeaderText(name: string | null | undefined, address: string | null | undefined): string`:
  - `cleanName = (name ?? "").trim() || "SIN NOMBRE"`
  - `cleanAddr = (address ?? "").trim()`
  - Retorna `cleanAddr ? `${cleanName}, ${cleanAddr}` : cleanName`.
- `createEmptyDraft(bundle, user)`:
  - Inicializa `observations: getDefaultObservationsText(bundle)`.
- `hasUserChanges(draft, bundle)`:
  - Compara `parseObservationLines(draft.observations).join("\n")` contra `parseObservationLines(getDefaultObservationsText(bundle)).join("\n")`.
  - Un borrador nuevo con `default_observations` precargadas mantiene `hasUserChanges === false`.
- `serverQuoteToDraft(sq, bundle)`:
  - Si `sq.observations == null`: usa `getDefaultObservationsText(bundle)`.
  - Si `sq.observations` es `string` (incluyendo `""`): conserva `sq.observations` exactamente igual.

### 2. Envío a Backend (`src/services/apiClient.ts`)
- En `buildQuotePayload(draft)`: enviar `observations: draft.observations` (preservando `""` explícito cuando el usuario borra todas las observaciones, sin convertirlo a `null`).

### 3. Editor Paso 2 (`src/features/quoter/Step2Client.tsx`)
- Reemplazar `<input list="tono-obs-suggestions" />` y `<datalist>` por:
  - `<textarea rows={5} ... />` controlado por `draft.observations`.
  - Texto guía en español indicando que cada línea se imprime como una observación y que **Enter** agrega otra línea.
  - Chips opcionales discretos de sugerencias frecuentes que agregan la frase en una nueva línea al final del `<textarea>` (deshabilitados en modo `readOnly`).

### 4. Vista Cliente (`src/features/quoter/ReferenceQuoteSheet.tsx`) y PDF Offline (`src/pdf/fallbackPdfBuilder.ts`)
- Barra `CLIENTE`: usar `formatClientHeaderText(draft.client_name_snapshot, draft.client_address_snapshot)` en mayúsculas.
- Bloque `OBSERVACIONES`: renderizar `parseObservationLines(draft.observations)` línea por línea; si queda vacío, no mostrar líneas predeterminadas ni duplicadas.
- En `fallbackPdfBuilder.ts`: envolver tanto el encabezado largo del cliente (`doc.splitTextToSize(..., pageW - 44)`) como líneas largas de observaciones (`doc.splitTextToSize(line, 80)`) para evitar desbordes.

---

## Archivos Afectados (`cotizador-tono-persianas-ui/`)
- `src/domain/folioUtils.ts`
- `src/services/apiClient.ts`
- `src/features/quoter/Step2Client.tsx`
- `src/features/quoter/ReferenceQuoteSheet.tsx`
- `src/pdf/fallbackPdfBuilder.ts`

---

## Criterios de Aceptación
1. Dirección presente → `ALEX GORDILLO, AV. PATRIA 1420, ZAPOPAN`; dirección vacía → `ALEX GORDILLO` sin coma.
2. Presionar **Enter** en Observaciones crea una nueva línea y se refleja en tiempo real en Vista Cliente y en el PDF offline.
3. Borrar todas las líneas deja el bloque `OBSERVACIONES` sin líneas fantasma.
4. Un borrador nuevo precarga `default_observations` sin disparar `hasUserChanges`.
5. Todos los archivos permanecen en ≤ 400 líneas; `yarn lint`, `yarn build` y `yarn dev` pasan sin errores.
