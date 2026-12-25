# Specification 04: Deferred Meaningful Folio, Size-Aware Pricing, 1:1 PDF & 7-Sheet Importer (`cotizador-tono-persianas-api/`)

## 1. Scope & Impact Summary
- **Target Subproject**: `cotizador-tono-persianas-api/` (Step A)
- **Key Deliverables**:
  - Alembic migration `0002_refinement_folio_contact.py` + idempotent SQLite schema upgrade helper (`user_profiles.operator_code`, `quotes.client_address_snapshot`, `quotes.client_phone_snapshot`, `quotes.is_folio_finalized`, `business_settings.default_visit_service`).
  - Deferred meaningful Folio (`services/folio_service.py`): `[YY]TP[MM]-[CANT][TIPO]-[CLI][PH2]-[OP]-[SEQ|TEMP]` where `PH2 = [last digit][3rd-from-last digit]` of optional phone, `[OP]` = operator initials, and `-[SEQ]` is atomically assigned ONLY when saved in PostgreSQL.
  - Size-aware 6-month pricing (`services/pricing_service.py`): strict per-item 6-month max, latest historical fallback with `⚠️ >6 meses sin compra`, plus non-intrusive `sibling_size_suggestion` when another roll width in the same family was purchased within 6 months.
  - 1:1 `Cotizacion ejemplo.png` WeasyPrint PDF (`templates/pdf/quote.html`) embedding official `tonopersianasLogo.jpg`, `banner_citibanamex_3msi.png`, and colored WhatsApp/Gmail/Facebook/Instagram SVG icons.
  - 7-sheet Master Workbook importer upgrade (`Historial_Compras` Excel serial dates, `Código_Material`, `Precio_Unitario_Sin_IVA_MXN`, `Insumos_y_Componentes` pack yield, duplicate-code size-mismatch warnings).
  - Edge-case `pytest` suite (`tests/test_refinements.py`: EC-22 through EC-30).
