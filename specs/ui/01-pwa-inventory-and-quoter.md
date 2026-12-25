# Specification: Mobile-First Spanish PWA, Offline Layer, Inventory & Quoter UI

## 1. Scope & Impact Summary
- **Target Subproject**: `cotizador-tono-persianas-ui/` (Milestones 3 & 4)
- **Brand & Language**: 100% **Spanish** (`lang="es"`), always displaying **`Toño Persianas`** (with **`ñ`**).
- **Stack**: React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + shadcn/ui (Base UI) + `vite-plugin-pwa` (Workbox) + Dexie.js (IndexedDB) + `jsPDF` (offline PDF fallback).
- **WhatsApp**: Out of scope for this release.

---

## 2. Offline-First Architecture (Dexie + Workbox)
```ts
// src/db/database.ts (Dexie v1)
catalog_cache: 'key'                                      // 'sync_bundle' read-only master catalog, 6m prices, templates, settings
quote_drafts: 'localId, folioBase, updatedAt, syncStatus' // Non-linear stepper local draft persistence
pending_sync_ops: '++id, entityType, localId, createdAt'  // Offline mutation queue
pending_pdf_uploads: '++id, localQuoteId, folioBase, status, createdAt' // Offline jsPDF Blob queue
```
- **Offline Capabilities**: View cached catalog/inventory, run *Modo Rápido*, create/edit `BORRADOR` drafts across all 4 stepper tabs, generate/download fallback `jsPDF` with warning & queue Blob in `pending_pdf_uploads`.
- **Online Required**: Transitioning to `VENDIDA`, cloning quotes (guarantees unique Folio & live 6-month rates), applying Mass Uploader imports, and primary WeasyPrint server PDF.
- **Auto-Sync**: On `online` event, app foreground resume, and manual `Sincronizar ahora` button, uploads queued `pending_pdf_uploads` to `POST /api/v1/quotes/{id}/pdf/upload` and displays `📤 N PDF(s) pendiente(s) de subir` badge until cleared.

---

## 3. Navigation & Core Screens (Mobile-First, 390×844+)
1. **Login (`Iniciar sesión`)**: Supabase Auth email/password (public signups disabled); retains cached session/role offline.
2. **Inicio (Dashboard)**:
   - Owner **Cotizaciones del año** KPI card (total + status breakdown).
   - Quick CTAs: `Modo Rápido`, `Nueva Cotización`, `Inventario`.
   - Sync status banner (`En línea` / `Sin conexión` / `📤 PDFs pendientes`).
3. **Modo Rápido (Rule 9)**:
   - Exactly 3 inputs: `Ancho aprox. (cm)`, `Alto aprox. (cm)`, `Categoría de tela`.
   - Displays price range (`MXN`, `IVA 16%`), red stale-price badge if applicable, plus **`Convertir a Cotización Formal`** (hydrates Step 2) and **`Nueva Estimación`**.
4. **Cotizador Formal — Non-Linear Top Stepper (Rule 10)**:
   - Interactive top bar: **`[1. Cliente] → [2. Medidas & Tela] → [3. Insumos/BOM] → [4. Vista Cliente]`** (free forward/backward jumps, auto-saved to Dexie).
   - Persistent badges: `⚠️ Cotización con modificaciones manuales`, red `⚠️ >6 meses sin compra`, `🔒 Cotización VENDIDA (Solo lectura)`.
   - **Step 1**: Client picker/creator, currency/tax toggle (`MXN`, `IVA 16%` default, configurable label/rate), discount (`DESC10`, %, fixed), observations.
   - **Step 2**: Multi-blind editor (room label e.g. `RECA JUGUETES`, width × height cm, fabric picker with obfuscated `internal_code`, 4-side clearances defaulting to `+10 cm` requiring reason when `<10 cm`, `+30 cm` tube badge, rotation/lienzo card + manual lienzo override, multi-blind optimization summary, extra services e.g. `VZ`).
   - **Step 3**: Dynamic BOM table per blind (real prices & markup visible to Dueño/Operador with obfuscated codes); add/remove/swap triggers modal: **`Actualizar plantilla maestra`**, **`Guardar variante personalizada`** (`TMP-...-CUSTOM`), or **`Solo en esta cotización`**.
   - **Step 4 (`Vista Cliente`)**: Matches reference quote layout (`TOÑO PERSIANAS`, red `FOLIO`, Spanish date, `CODIGO | PRODUCTO | CANTIDAD | PRECIO | IMPORTE | $/m2`, `PERSIANAS`, `SUBTOTAL`, `DESCUENTO`, `IVA`, `TOTAL`, `A PAGAR: 3/6/9/12 PAGOS*`, footer) — zero purchase costs/markup shown.
   - **Dual PDF Export**:
     - If `has_manual_overrides = true` → mandatory confirmation dialog listing all overrides.
     - Online → downloads WeasyPrint server PDF (`POST /api/v1/quotes/{id}/pdf`).
     - Offline/unreachable → warning dialog (*"⚠️ PDF generado en modo sin conexión (calidad básica)..."*), downloads `jsPDF` fallback, stores Blob in Dexie for auto-upload on reconnect.
5. **Inventario**:
   - Tabs: `Existencias` (view/adjust stock), `Herramientas` (custody check-out/check-in), `Compras` (register purchase clearing `⚠️ >6 meses sin compra`), and **`Importar Excel/CSV`** (3-step Safe Mass Uploader: template/upload → dry-run diff table → `Agregar solo nuevos` + double-warning red modal for permanent updates).
6. **Ajustes**: `business_settings`, installment plans, markup (`2.45`), currency/tax defaults, master BOM templates (Owner edit, Operator read-only).

---

## 4. Verification Plan (Single-Run Rule)
- Run once in `cotizador-tono-persianas-ui/`: `yarn lint`, `yarn build`, `yarn dev`.
- Stop immediately on any failure, report exact error, and wait for approval before fixing.
