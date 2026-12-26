# API Spec 14 — Reparaciones Flexibles (`REP`), Tela Libre y Patrones de Reparación

## 1. Base de Datos y Migraciones
- Nueva migración Alembic `0008_flexible_repairs_and_description.py` (`down_revision = "0007_catalog_kind_and_courtesy"`) + actualización idempotente en `sqlite_migrations.py`.
- Nuevas columnas en `quote_blinds`:
  - `is_service_item BOOLEAN NOT NULL DEFAULT FALSE`
  - `custom_description TEXT NULL`
- Backfill idempotente en filas existentes donde `include_fabric = FALSE`, `product_id` apunta a `catalog_kind = 'SERVICE'`, o `product_code_snapshot LIKE 'REP%'`.

## 2. Esquemas y Motor de Cálculo
- `QuoteBlindIn`: añade `is_service_item: bool = False`, `custom_description: str | None = None`, y permite `width_cm >= 0`, `height_cm >= 0`.
- Medidas obligatorias (`> 0`) para persianas reales (`not is_service_blind`), reparaciones con tela (`include_fabric = True`) o plantillas con reglas por metro lineal (`PER_LINEAR_METER_WIDTH` / `PER_LINEAR_METER_HEIGHT`); opcionales (`0`) en reparaciones de insumos fijos sin tela.
- Plantilla de insumos opcional en reparaciones (`is_service_blind = True`): **sin** fallback automático a `prod.default_bom_template_id` ni a la plantilla maestra de `fabric_category_id` cuando `bom_template_id is None`.
- Tela libre en reparaciones (`cloth_sku_resolver.py`): permite elegir cualquier tela activa (`FABRIC`/`REPAIR`) del catálogo con o sin `product_id`, manteniendo estrictamente el bloqueo de color (`422 COLOR_MISMATCH`) y sin convertir una reparación `REP` (`product_id=None`) en producto final.
- Código visible (`product_code_snapshot`): código de catálogo (`REPT*`, `REPI*`, `REPT*I*`) cuando existe `product_id`, o **`REP`** para cualquier reparación sin código de catálogo (jamás `TL-*`).
- Descripción (`fabric_name_snapshot`): prioriza `custom_description` si tiene texto; si está vacío usa `prod.name` o `"SERVICIO DE REPARACIÓN"` (agregando modelo/color solo si `include_fabric = True` y no se repiten).
- Folio: cotizaciones solo de reparaciones (incluso con tela libre) conservan prefijo `RP`.
- PDF (`pdf_service.py`): omite medidas, lienzos y `$/m²` cuando `width_cm <= 0` o `height_cm <= 0`.

## 3. Endpoint de Patrones `REP`
- `GET /api/v1/bom-templates/repair-patterns`: agrupa reparaciones `REP` (`is_service_item = True`, `product_id IS NULL`) en cotizaciones no canceladas por firma de insumos compartidos y uso de tela, devolviendo sugerencia de familia de plantilla (`REPI*` solo insumos, `REPT*I*` tela + insumos, `REPT*` solo tela), conteo, porcentaje, descripciones de ejemplo y `top_insumos`.
