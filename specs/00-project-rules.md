# Specification: Project Rules & Spec-Driven Workflow Configuration

## 1. Overview & Impact Summary
- **Target Scope**: Repository Root (`GEMINI.md`, `.editorconfig`, `.gitignore`, and `specs/`)
- **Persisted Files**:
  1. `[NEW]` `GEMINI.md`
  2. `[NEW]` `.editorconfig`
  3. `[NEW]` `.gitignore`
  4. `[NEW]` `specs/_template.md`
  5. `[NEW]` `specs/00-project-rules.md`
  6. `[NEW]` `specs/api/01-database-and-core-api.md`
  7. `[NEW]` `specs/api/02-quoter-engine-and-pdf.md`
  8. `[NEW]` `specs/api/03-spreadsheet-mass-uploader.md`
  9. `[NEW]` `specs/ui/01-pwa-inventory-and-quoter.md`

---

## 2. Functional Requirements & Acceptance Criteria

| ID | Rule / Requirement | Acceptance Criteria |
| :--- | :--- | :--- |
| **REQ-1** | **Read-Only Inspection by Default** | Whenever asked to check, inspect, review, or explain anything, perform 0 file modifications until explicitly instructed. |
| **REQ-2** | **Pre-Change Impact Report (Small Changes)** | For direct/small changes without a full plan, state: (1) what changes, (2) exact file paths, and (3) total file count, then wait for approval. |
| **REQ-3** | **3-Phase Spec-Driven Workflow** | Complete **Phase 1 (Plan Approval)** → **Phase 2 (Spec Approval, then saved to `specs/`)** → **Phase 3 (Implementation)**. |
| **REQ-4** | **Post-Change Single-Run Verification** | Run verification commands **once** (`uv run pytest` for API; `yarn lint`, `yarn build`, `yarn dev` for UI). Stop immediately on failure and report before fixing. |
| **REQ-5** | **Modularity & 400-Line Limit** | Keep all files single-responsibility and ≤ 400 lines unless explicitly approved. |
| **REQ-6** | **Single-Folder Focus** | Modify strictly 1 folder per milestone/step (`root`, `cotizador-tono-persianas-api/`, or `cotizador-tono-persianas-ui/`). |
| **REQ-7** | **Branding, Spanish, Private PDFs & Git Hygiene** | 100% Spanish with **`Toño Persianas`** (`ñ`), private local PDFs gitignored, and zero unsolicited `git commit` or `git push`. |
