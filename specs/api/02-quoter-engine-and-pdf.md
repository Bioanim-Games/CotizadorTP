# Specification: Quoter Engine, Quote Lifecycle, Immutability & Dual PDF Archive

## 1. Scope & Impact Summary
- **Target Subproject**: `cotizador-tono-persianas-api/` (Milestone 2)
- **Goal**: Implement deterministic blind calculation math (Rules 1, 3–8, 11–13), *Modo Rápido* (Rule 9), collision-free Folio + atomic yearly counter, `VENDIDA` immutability triggers & API guards, WeasyPrint primary PDF generator, private local `PdfStorageProvider`, and delayed offline fallback PDF upload endpoint.

---

## 2. Tables & Immutability Triggers
- `bom_templates` & `bom_template_items` (`PER_BLIND`, `PER_LINEAR_METER_WIDTH`, `PER_LINEAR_METER_HEIGHT`, `PER_LIENZO`, `FIXED`; supports master templates and custom variants like `TMP-SHEER-WOODEN-CUSTOM`).
- `quote_year_counters` (`year SMALLINT PK`, `last_seq INTEGER`).
- `quotes`, `quote_blinds`, `quote_bom_items`, `quote_service_items`, `quote_override_logs`, `quote_pdfs`.
- **PostgreSQL `VENDIDA` Immutability Triggers**:
  - `BEFORE UPDATE OR DELETE ON quotes` blocks any mutation once `OLD.status = 'VENDIDA'`.
  - `BEFORE INSERT OR UPDATE OR DELETE` on `quote_blinds`, `quote_bom_items`, `quote_service_items` blocks mutations when parent quote is `'VENDIDA'`.
  - `quote_pdfs` stays append-only so archived PDFs can still be generated/retrieved for `VENDIDA` quotes.

---

## 3. Deterministic Business Formulas
1. **Clearances & `+30 cm` Tube Allowance (Rule 3)**:
   - Defaults: `+10 cm` on all 4 sides (`top`, `bottom`, `left`, `right`).
   - Any side `< 10 cm` (down to `0 cm`) **requires** `clearance_overrides`: `{ side, applied_cm, reason (min 3 chars) }`, else HTTP `422`.
   - `effective_width_cm = width_cm + clearance_left_cm + clearance_right_cm`
   - `effective_drop_cm = height_cm + clearance_top_cm + clearance_bottom_cm + 30.0` (`+30 cm` always added AFTER clearances).
2. **Extensible Roll Widths, Rotation & Lienzos (Rules 4 & 5)**:
   - Evaluate every active roll width `w` in `material_roll_widths` (`1..N`).
   - Surface Spanish warnings whenever `effective_width_cm > max_width_cm`, `effective_drop_cm > max_height_cm`, or `area_m2 > max_area_m2`.
   - **Rotation** allowed **ONLY** if `is_rotatable = true` AND `w >= effective_drop_cm`: `lienzos = 1`, `fabric_linear_meters = effective_width_cm / 100.0`.
   - **Standard** (vertical): `lienzos = ceil(effective_width_cm / w)`, `fabric_linear_meters = (lienzos * effective_drop_cm) / 100.0` (whole lienzos billed; waste absorbed).
   - Manual `applied_lienzos` override requires `lienzo_override_reason` and logs `quote_override_logs`.
3. **Multi-Blind Optimization (Rule 6)**:
   - For `≥ 2` blinds sharing `material_id`, evaluate First-Fit Decreasing strip packing across each active roll width `w` where `sum(effective_width_i) <= w`, consuming `max(effective_drop_i) / 100.0` linear meters per strip while preserving every blind's clearances + `+30 cm` tube allowance. Store full comparison in `calculation_snapshot.multi_blind_optimization`.
4. **Markup, Discount, Tax (After Discount) & Installments**:
   - `unit_net_price = round((fabric_cost + hardware_cost) * markup_multiplier, 2)` (default `2.45`).
   - `price_per_m2 = round(unit_net_price / ((width_cm / 100) * (height_cm / 100)), 2)`.
   - `subtotal_amount = sum(quote_blinds.line_total_net) + sum(quote_service_items.line_total)`.
   - `discount_amount`: `PERCENT` (`subtotal * value / 100`), `FIXED` (`min(subtotal, value)`), or `0`.
   - `taxable_base = max(0, subtotal_amount - discount_amount)`.
   - `tax_amount = round(taxable_base * tax_rate, 2)` if `tax_enabled` else `0.00`.
   - `total_amount = round(taxable_base + tax_amount, 2)`.
   - Installments (`3/6/9/12 PAGOS*`): `financed_total = round(total_amount * (1 + commission_rate), 2)`, `installment = round(financed_total / months, 2)`.
5. **Collision-Free Folio & Yearly Sequence**:
   - Offline/initial: `[YY]TP[MM]-[UNIQ4]` (Crockford Base32, e.g. `26TP01-K7M4`).
   - On sync / PDF archival: atomic `quote_year_counters` increment appends `-01`, `-02`, etc. (`26TP01-K7M4-01`).

---

## 4. Quoter & PDF Endpoints (`/api/v1`)
- `GET / POST / PATCH /api/v1/bom-templates`
- `POST /api/v1/quick-quote/estimate` (3 inputs → `{ min_estimated_total, max_estimated_total, warnings }`)
- `GET / POST / PATCH /api/v1/quotes` & `POST /api/v1/quotes/calculate`
- `POST /api/v1/quotes/{id}/transition` (`BORRADOR → ENVIADA → VENDIDA | CANCELADA`)
- `POST /api/v1/quotes/{id}/clone` (new unique `folio_base`, `yearly_seq = null`, fresh 6-month max rates)
- `POST /api/v1/quotes/{id}/pdf` (WeasyPrint landscape Spanish template matching `Toño Persianas` reference; requires `confirm_manual_overrides=true` if `has_manual_overrides=true`; saves privately to `PDF_STORAGE_DIR`)
- `POST /api/v1/quotes/{id}/pdf/upload` (accepts delayed offline `PWA_FALLBACK` PDF upload; saves to `PDF_STORAGE_DIR`; assigns `yearly_seq`)
- `GET /api/v1/quotes/{id}/pdf` (authenticated download only)
- `GET /api/v1/quotes/stats/yearly?year=YYYY` (Owner yearly quote counter)

---

## 5. Edge Cases & Verification (Single-Run Rule)
- Mandatory `pytest` coverage for **EC-01 through EC-17** (see master `specs.md`).
- Run once: `uv run pytest` and FastAPI startup check.
