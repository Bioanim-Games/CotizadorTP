# Specification: Phase 2B — Inventory Overhaul, Smart Final Products, Modo Rápido by Model, Net+IVA Costs, Global Alignment & Docs Page (UI)

## 1. Scope & Impact Summary
- **Target Subproject**: `cotizador-tono-persianas-ui/`
- **Total Files Affected**: 27 files (7 new, 20 modified, 0 deleted), all strictly ≤ 400 lines.
- **Key Deliverables**:
  1. Move `is_rotatable` ("Permite rotación vertical") off Final Products and onto Cloth (`FABRIC`/`REPAIR`) editing in `StockTab`, showing a `Rotable` badge.
  2. Upgrade **Productos Finales** editor: smooth scroll + focus on `Código` when clicking Edit, `?` on every field, and case-insensitive `Código` autocomplete that loads existing product data (`Actualizar`) or switches to `Crear` when edited to a new code.
  3. Upgrade **Modo Rápido**: show & edit the Final Product's insumos inline, add optional `Modelo` autocomplete selector, display exact per-model split variations with **Total con IVA destacado + subtotal neto**, and transfer product + model + edited insumos into Formal Quote.
  4. Upgrade **Compras**, **Herramientas**, and add **Proveedores** tab: register purchases for both Materials/Insumos and Tools (existing or inline new item with `?` code builder guide), linked `Sin IVA ↔ Con IVA` inputs, aligned history table with clickable code description popover + `Antes → Ahora` code rename hint, 11 tool statuses, and full Suppliers CRUD + code change history viewer.
  5. Simplify Step 3 (and Modo Rápido) `+ Agregar insumo`: single button appending a blank row, smooth scroll + cursor focus on first textbox, auto `"Insumo agregado manualmente"` on Enter for non-matching text, and both **Neto (sin IVA)** and **Con IVA** displayed per row and in the blind summary bar.
  6. Global vertical column alignment audit across **Todas las Cotizaciones**, **Últimas 10 cotizaciones**, **Compras**, **Existencias**, **Productos y Plantillas**, **Herramientas**, and **Proveedores**.
  7. New searchable Spanish **Documentación / Ayuda** page (`/ayuda`) covering every rule, code convention, status, permission, and workflow of `Toño Persianas`.

## 2. Verification Plan (Single-Run Rule)
- Run once in `cotizador-tono-persianas-ui/`:
  - `yarn lint`
  - `yarn build`
  - `yarn dev` startup verification.
