# Specification: Separate Final Products vs Repair Services, Optional Fabric & Courtesy ($0) UI (UI)

## 1. Scope & Impact Summary
- **Target Subproject**: `cotizador-tono-persianas-ui/`
- **Total Files Affected**: 16 files (2 new, 14 modified, 0 deleted), all strictly ≤ 400 lines.
- **Key Deliverables**:
  1. Add `catalog_kind: "PRODUCT" | "SERVICE"` across types, Inventory CRUD (`ProductsAndTemplatesTab`, `FinalProductsTableSection`, `BomTemplatesTableSection`, `TemplateEditorModal`), separating Final Products vs Repair Services and Product Templates vs Repair Templates.
  2. Split Step 1 (`Step1Measures.tsx`): real blinds (`BlindMeasureCard` filtered to `PRODUCT`) vs **Servicios y Reparaciones** (`+ Agregar reparación` using new `RepairServiceCard.tsx` with Ancho × Alto, optional fabric toggle `include_fabric`, repair templates `TMP-REP-*`, and courtesy toggle `Cortesía / Garantía ($0)`, plus fixed services with courtesy toggle `Cortesía ($0)`).
  3. Modularize Step 3 (`Step3BlindBomCard.tsx` + `Step3InsumosAndAdjustments.tsx`) to support repair badges (`Reparación`, `Solo insumos`, `Cortesía ($0)`) and kind-filtered templates.
  4. Render `-` in `PRECIO` and `IMPORTE` for courtesy items (both repairs — preserving `$/m²` — and fixed services) across `ReferenceQuoteSheet.tsx` and `fallbackPdfBuilder.ts`, and count only real `PRODUCT` blinds in `PERSIANAS`.
  5. Filter Modo Rápido to `Productos` by default with a compact `Productos | Reparaciones` switcher.

## 2. Verification Plan (Single-Run Rule)
- Run once in `cotizador-tono-persianas-ui/`:
  - `yarn lint`
  - `yarn build`
  - `yarn dev` startup verification.
