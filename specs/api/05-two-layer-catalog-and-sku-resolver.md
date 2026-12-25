# Specification 05: Two-Layer Catalog (`FinalProduct` vs. Unique Cloth Material SKUs) & Auto SKU Resolver (`cotizador-tono-persianas-api/`)

## 1. Scope & Impact Summary
- **Target Subproject**: `cotizador-tono-persianas-api/` (Step A)
- **Key Deliverables**:
  - `alembic/versions/0003_final_products_and_unique_materials.py`: `products` table (unique `product_code` e.g. `SENT02`, `ROLT06`, `REPT02`), `materials.product_id`, `materials.roll_width_cm`, unique `materials.internal_code`, `quote_blinds.product_id`, `quote_blinds.product_code_snapshot`.
  - Unique Cloth Material Code convention: `TL-[TIPO]-[MOD]-[COL]-[ANCHO_CM]` (zero duplicate codes in `materials`).
  - Automatic optimal cloth SKU resolution from `(product_id, model, color_variant)` + dimensions/clearances/rotation/lienzos (`quote_calculator.py`), rendering `product_code_snapshot` (`SENT02`) on customer PDFs while keeping exact cloth SKU internally.
  - Priority sibling-size suggestion in `pricing_service.py` (same `product_id + model + color_variant` different roll width first).
  - `POST /api/v1/quick-quote/estimate` supporting either `fabric_category_id` or `product_id` (zero client details).
  - `GET/POST /api/v1/catalog/products` + `products` included in `/api/v1/catalog/sync-bundle`.
  - `folio_service.py`: honor configured `user.operator_code` directly.
  - Automated tests **EC-22 through EC-33** (`tests/test_refinements.py`).
