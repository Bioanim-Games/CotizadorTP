# Especificación API 08 — Dirección del Cliente y Observaciones Multilínea en PDF Oficial (`Toño Persianas`)

## Objetivo
Alinear el renderizado del PDF oficial (`WeasyPrint`) con **Paso 2 (Cliente)** y **Vista Cliente**:
1. Mostrar la dirección del cliente después del nombre, separada por coma, cuando exista (`NOMBRE, DIRECCIÓN`). Si no existe dirección, mostrar únicamente `NOMBRE` sin coma sobrante.
2. Renderizar exactamente las observaciones multilínea capturadas por el usuario en `quote.observations` (una línea por salto de línea), respetando ediciones o borrado completo (`""`), y manteniendo respaldo con `default_observations` solo en cotizaciones heredadas con `quote.observations is None`.

---

## Contratos de Datos y Lógica

### 1. Encabezado `CLIENTE` (`client_header_text`)
- `client_name = (quote.client_name_snapshot or "SIN NOMBRE").strip()`
- `client_addr = (quote.client_address_snapshot or "").strip()`
- `client_header_text = f"{client_name}, {client_addr}" if client_addr else client_name`
- Se renderiza en mayúsculas dentro de `.client-bar .name` (`text-transform: uppercase`).

### 2. Resolución de Líneas de Observaciones (`_resolve_observation_lines`)
- Firma: `_resolve_observation_lines(observations: str | None, default_obs: list[str]) -> list[str]`
- Reglas:
  - Si `observations is None` (cotizaciones legadas): `[str(s).strip() for s in default_obs if str(s).strip()]`.
  - Si `observations is not None` (incluyendo `""`): `[line.strip() for line in observations.splitlines() if line.strip()]`.
- En `quote.html`:
  - Renderizar `<div class="obs-title">OBSERVACIONES</div>` y `<div class="obs-list">` solo cuando `observation_lines` no está vacío.
  - Imprimir cada línea dentro de `<div>{{ obs }}</div>` sin duplicar `profile.default_observations`.

---

## Archivos Afectados (`cotizador-tono-persianas-api/`)
- `src/api/services/pdf_service.py`: helpers `_build_client_header_text` y `_resolve_observation_lines`, y paso de `client_header_text` y `observation_lines` al template Jinja2.
- `src/api/templates/pdf/quote.html`: uso de `{{ client_header_text }}` en `.client-bar` y `{% for obs in observation_lines %}` en `.obs-list`.
- `tests/test_phase2_ownership_catalog_and_pdf.py` (o `tests/test_phase2b_suppliers_tools_and_quick_quote.py`): pruebas unitarias/integración para `_resolve_observation_lines` (`"L1\nL2"`, `""`, `None`), formato de encabezado con/sin dirección y renderizado HTML.

---

## Criterios de Aceptación
1. Con `client_name_snapshot="ALEX GORDILLO"` y `client_address_snapshot="Av. Patria 1420, Zapopan"`, el HTML/PDF contiene `ALEX GORDILLO, Av. Patria 1420, Zapopan` (mostrado en mayúsculas por CSS).
2. Con `client_address_snapshot` vacío o `None`, no aparece coma después del nombre.
3. Con `observations="PA - PLANTA ALTA\nRequiere escalera"`, el bloque `OBSERVACIONES` imprime únicamente esas 2 líneas.
4. Con `observations=""`, el bloque `OBSERVACIONES` no imprime líneas fantasma ni observaciones predeterminadas.
5. Con `observations=None` (legado), se muestran `profile.default_observations`.
6. Todos los archivos permanecen en ≤ 400 líneas y `uv run pytest` + arranque FastAPI pasan sin errores.
