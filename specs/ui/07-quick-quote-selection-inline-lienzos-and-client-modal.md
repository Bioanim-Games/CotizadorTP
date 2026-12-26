# Specification: Quick Quote Multi-Selection, Smart Destination Guard, Inline Lienzos & Client Fullscreen Modal (UI)

## 1. Scope & Impact Summary
- **Target Subproject**: `cotizador-tono-persianas-ui/`
- **Total Files Affected**: 11 files (5 new, 6 modified, 0 deleted), all strictly ≤ 400 lines.
- **Key Deliverables**:
  1. Remove the top `Lienzos` field from Modo Rápido (always starting in automatic calculation) and compute real automatic `appliedLienzos` in the inline BOM preview (`buildQuickQuotePreviewBom`).
  2. Show explicit **`Rotada`** badge whenever automatic vertical rotation produces `1 lienzo`, and make `lienzos` editable inline per model row inside `QuickQuoteVariantsTable` with immediate API/offline recalculation and one-click **`Auto`** reset.
  3. Replace the ambiguous top button with row selection checkboxes (`Seleccionar todas` + per-row) and **`Cotizar seleccionadas (N) →`**, keeping per-row **`Cotizar →`** as a 1-click shortcut.
  4. Add **`QuickQuoteConvertModal`** guarding the active quote in the Cotizador: direct transfer on clean drafts, explicit choice (`Agregar a actual` vs `Guardar borrador y crear nueva`) on dirty `BORRADOR`, prominent warning on `ENVIADA`, and strict read-only protection (`Crear nueva` / `Cancelar`) on `VENDIDA`, `CANCELADA`, or another seller's quote.
  5. Add **`Vista Cliente`** button opening fullscreen **`QuickQuoteClientModal`** (`100vw × 100vh`, `Esc` to close) branded for **Toño Persianas**, hiding all internal fabric/hardware costs, product/SKU codes, roll widths, rotation flags, and internal warnings.

## 2. Verification Plan (Single-Run Rule)
- Run once in `cotizador-tono-persianas-ui/`:
  - `yarn lint`
  - `yarn build`
  - `yarn dev` startup verification.
