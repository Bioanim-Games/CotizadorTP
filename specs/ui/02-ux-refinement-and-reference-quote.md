# Specification 02: UX Refinement, 2-Layer Quoter Flow, Real History Navigation & 1:1 Reference Quote (`cotizador-tono-persianas-ui/`)

## 1. Scope & Impact Summary
- **Target Subproject**: `cotizador-tono-persianas-ui/` (Step B)
- **Key Deliverables**:
  - Official brand assets (`public/assets/logo-black.png` favicon/PWA/header, `tono-photo-logo.jpg`, `banner-citibanamex-3msi.png`).
  - Clean `Inicio` (stale-price banner REMOVED from `Inicio`), quick `Salir` logout button, `←` back button, real History API navigation (`useAppHistory.ts`), and `Últimas 10 cotizaciones` with smart click routing.
  - Zero ghost drafts (`hasUserChanges` guard) + smart 2-step `Nueva` confirmation guard.
  - Agile 4-step non-linear stepper (`1. Medidas y Tela` with `Producto → Modelo → Color → Medidas → Auto-selected Cloth SKU` + stale/sibling warnings ONLY here + auto-`VZ` → `2. Cliente` with optional address & phone → `3. Insumos y Ajustes` with hidden-by-default Moneda/Sufijo/IVA/Descuento/Utilidad & autocomplete → `4. Vista Cliente` 1:1 `Cotizacion ejemplo.png` showing `product_code_snapshot` + offline `jsPDF` with embedded assets).
  - `Modo Rápido` aligned to 2-layer catalog (zero client details; 3 inputs: `Ancho aprox.`, `Alto aprox.`, `Producto Final o Categoría`).
  - Clean `Inventario` (`Existencias` + `Último precio registrado`, zero duplicate codes, zero `"Costo máx. 6m"`).
  - Reusable `?` Spanish help modals (`FieldHelpButton.tsx` + `helpTexts.ts`).
  - 100% Spanish UI audit: zero English words/acronyms (`BOM`, `Override`, `Stock`, `Tax` for `MXN`).
