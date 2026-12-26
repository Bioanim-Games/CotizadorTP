# Specification: Compact Quick Quote Table & Optional Rotation Controls (UI)

## 1. Scope & Impact Summary
- **Target Subproject**: `cotizador-tono-persianas-ui/`
- **Total Files Affected**: 8 modified files (0 new, 0 deleted), all strictly ≤ 400 lines.
- **Key Deliverables**:
  1. Stack `ROLLO / LIENZOS` vertically into two compact rows (`flex flex-col items-end gap-1`), widen page container from `max-w-4xl` to `max-w-5xl`, and give `MODELO / TELA` `min-w-[240px]` so model titles, codes, and badges read comfortably without vertical wrapping.
  2. Support optional rotation (`allow_rotation: true` by default) in both API and offline math (`clothSkuResolver.ts`, `quoteMath.ts`, `quickQuoteOffline.ts`, `quickQuoteActions.ts`).
  3. Add a global **`Permitir rotación`** switch above the variants table (shown only when at least one variant has `can_rotate === true`) and a compact per-row toggle button (**`Rotada`** ↔ **`Sin rotar`**) shown strictly on variants where `can_rotate === true` and no manual lienzo override is active. Non-rotatable fabrics (`is_rotatable = false`) never display rotation controls.

## 2. Verification Plan (Single-Run Rule)
- Run once in `cotizador-tono-persianas-ui/`:
  - `yarn lint`
  - `yarn build`
  - `yarn dev` startup verification.
