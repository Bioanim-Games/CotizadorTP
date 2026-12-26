# Specification: Strict Fabric Color Lock & Color-Encoded Fabric Codes (UI)

## 1. Scope & Impact Summary
- **Target Subproject**: `cotizador-tono-persianas-ui/`
- **Total Files Affected**: 17 files (1 new, 16 modified, 0 deleted), all strictly ≤ 400 lines.
- **Key Deliverables**:
  1. Add `fabricCodeBuilder.ts` providing `quickQuoteVariantKey()` (`MODEL::COLOR`), `suggestFabricCode()` (`TL-[FAM]-[MOD3]-[COL3]-[ANCHO]`), and unified `suggestItemCode()`.
  2. Enforce strict color lock in Formal Quoter (`clothSkuResolver.ts`, `quoteMath.ts`, `BlindRollSelector.tsx`): remove silent fallback to other models/colors, restrict `availableRolls` strictly to roll widths of the exact same `(product, model, color)`, and display a fixed `Único ancho en este color` badge when a color only comes in 1 roll width.
  3. Upgrade Modo Rápido (`quickQuoteOffline.ts`, `quickQuoteActions.ts`, `QuickQuoteForm.tsx`, `QuickQuotePage.tsx`, `QuickQuoteVariantsTable.tsx`, `QuickQuoteClientModal.tsx`): group strictly by `(model, color_variant)`, add `Color (opcional)` combobox, key all row actions (checkboxes, inline lienzos, per-row rotation) by `MODEL::COLOR`, always send `model + color_variant` on row recalculation, and show Model + Color cleanly in both internal and Client Views.
  4. Upgrade Compras & Existencias (`PurchaseNewItemFields.tsx`, `PurchaseCreateForm.tsx`, `PurchasesTab.tsx`, `InventoryPage.tsx`, `StockTab.tsx`, `StockActionForms.tsx`, `helpTexts.ts`): fix `new_material`/`new_tool` payload keys, capture `Producto final`, `Modelo`, and required `Color` when registering or editing fabrics, and suggest color-encoded `TL-[FAM]-[MOD3]-[COL3]-[ANCHO]` codes.

## 2. Verification Plan (Single-Run Rule)
- Run once in `cotizador-tono-persianas-ui/`:
  - `yarn lint`
  - `yarn build`
  - `yarn dev` startup verification.
