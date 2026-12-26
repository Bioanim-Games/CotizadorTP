# UI Spec 11 — Reparaciones Flexibles (`REP`), Tela Libre, Patrones `REP` y Ayuda

## 1. Tipos, Sincronización y API
- `DraftBlind` (`src/types/quote.ts`): añade `custom_description?: string`.
- `ServerQuoteBlind`: añade `is_service_item?: boolean` y `custom_description?: string | null`.
- `RepairPatternsResponse` (`src/types/domain.ts`) y `apiClient.getRepairPatterns()` (`GET /api/v1/bom-templates/repair-patterns`).
- `buildQuotePayload`: envía `is_service_item` y `custom_description`.
- `serverQuoteToDraft`: preserva `is_service_item`, `custom_description` y mantiene `product_id = ""` cuando es una reparación libre `REP` (sin heredar `mat.product_id`).
- `buildOfflineMeaningfulFolio`: usa materiales de partidas no-servicio para mantener token `RP` en cotizaciones de puras reparaciones con tela libre.

## 2. Motor Offline y Hoja Cliente / PDF
- `clothSkuResolver.ts`: en reparaciones (`is_service_item = true`), busca telas activas en todo el catálogo (`FABRIC`/`REPAIR`) manteniendo estrictamente el bloqueo de color por `(model, color_variant)` y sin reclasificar `product = null` a un producto final.
- `bomPreviewMath.ts`: `resolveTemplateForBlind` no hace fallback en reparaciones (`isServiceItem = true`); extrae `buildClientQuoteRows()` compartido por `ReferenceQuoteSheet.tsx` y `fallbackPdfBuilder.ts`, mostrando código `REP` cuando no hay servicio de catálogo y omitiendo `0.00m X 0.00m` / `$/m²` cuando las medidas son `0`.
- `quoteMath.ts`: soporta medidas vacías (`0`) en reparaciones sin tela ni reglas por metro lineal; valida medidas > 0 cuando incluye tela o insumos por metro lineal.

## 3. UI de Reparaciones
- `Step1Measures.addRepair()`: inicia 100% en blanco (`product_id: ""`, `custom_description: ""`, `bom_template_id: null`, medidas vacías, ubicación vacía, sin tela).
- `RepairServiceCard.tsx`:
  - Selector `Código de reparación (opcional)` con **"Sin código (REP — reparación libre)"**.
  - Al elegir un código del catálogo (`REPT*`/`REPI*`/`REPT*I*`): actualiza `bom_template_id` al default del servicio y, si el servicio lleva tela vinculada, marca automáticamente `Incluir cambio de tela` precargando esa tela default (editable a cualquier tela del catálogo).
  - Al volver a **"Sin código (REP)"**: conserva `bom_template_id`, insumos y `custom_description` del usuario.
  - Campo `Descripción de la reparación` siempre visible y editable.
  - Selector `Plantilla de insumos (opcional)` con **"Sin plantilla (insumos manuales en Paso 3)"**.
  - Selector de tela libre: lista todos los modelos activos del catálogo → color fijo → `BlindRollSelector` solo anchos de ese mismo color.

## 4. Panel "Patrones de reparaciones REP" y Ayuda
- `RepairPatternsSection.tsx` (nuevo) integrado en `ProductsAndTemplatesTab.tsx` + soporte `initialDraft` en `TemplateEditorModal.tsx` para crear plantillas de servicio (`TMP-REPI-*`, `TMP-REPTI-*`, `TMP-REP-*`) desde un patrón detectado.
- Actualización integral de `docsContent.ts` y `helpTexts.ts`.
