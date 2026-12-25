# Specification: Phase 2 — Quotes Table, Ownership Controls, Catalog CRUD, Searchable Autocomplete, Step 1–4 UX & 1:1 PDF (UI)

## 1. Scope & Impact Summary
- **Target Subproject**: `cotizador-tono-persianas-ui/`
- **Total Files Affected**: 34 files (12 new, 22 modified, 0 deleted), all strictly ≤ 400 lines.
- **Key Deliverables**:
  1. Reusable `SearchableCombobox` (strict selection + free-text `allowCustomValue` mode) deployed across quote switcher (full readable text, deduplicated by `serverId`), Final Products, Fabric Models, Colors, Roll Selector, Optional Insumo Packages, Insumos, Currency, Inventory Purchases, Quick Quote, and User Reassignment.
  2. New full **Cotizaciones** screen (`/cotizaciones`) ordered newest to oldest with green (`VENDIDA`) and red (`CANCELADA`) rows, search & filters (all users visible by default), quick actions, ownership badge, reassignment modal (`owner`/`admin` allowed even on `VENDIDA`), reversible cancellation/restore buttons, and direct unsent-draft deletion.
  3. New **Productos y Plantillas** management tab in Inventory for `owner`/`admin` CRUD of Final Products and Insumo Templates, plus readable `[TIPO]-[DESC]-[PROV]` codes and supplier editing in Stock.
  4. Step 1 upgrades: editable `Rollo seleccionado` with impact warning & 1-click **"Usar rollo recomendado"** button, visible chevron on `Holguras`, `?` help icons on every field across the app, and removal of duplicate `⚠️` icons.
  5. Step 3 upgrades: editable manual unit price per insumo (`Modificado manualmente`; blank reverts to automatic rules), free-text custom insumos (`Insumo agregado manualmente`), aligned inputs (`items-start`) with dedicated lower label sub-row, column headers, zebra striping, and horizontal row traceability.
  6. Step 4 (Vista Cliente) upgrades: move **Descuento** from Step 3 to a quick-access panel at the bottom of Vista Cliente, remove `"Ajuste manual del total final (opcional)"`, unify product display names, and align `ReferenceQuoteSheet` + `fallbackPdfBuilder` 1:1 with multi-page cumulative subtotals.

## 2. Verification Plan (Single-Run Rule)
- Run once in `cotizador-tono-persianas-ui/`:
  - `yarn lint`
  - `yarn build`
  - `yarn dev` startup verification.
