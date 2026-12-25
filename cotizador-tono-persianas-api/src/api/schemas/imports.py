"""Pydantic v2 schemas for Safe Spreadsheet Mass Uploader (.xlsx / .csv)."""

from datetime import datetime
import uuid

from pydantic import BaseModel, ConfigDict


class ImportFieldDiff(BaseModel):
    field: str
    old_value: str | None
    new_value: str | None


class ImportChangeItem(BaseModel):
    change_id: str
    sheet: str
    row_number: int
    internal_code: str
    record_label: str
    diffs: list[ImportFieldDiff]


class ImportInvalidRow(BaseModel):
    sheet: str
    row_number: int
    reason: str


class ImportPreviewSummary(BaseModel):
    new_catalog_count: int
    append_purchases_count: int
    changed_records_count: int
    unchanged_count: int
    invalid_count: int


class ImportPreviewOut(BaseModel):
    preview_session_id: uuid.UUID
    filename: str
    summary: ImportPreviewSummary
    changes: list[ImportChangeItem]
    invalid_rows: list[ImportInvalidRow]
    warning_message: str | None = None


class ImportApplyRequest(BaseModel):
    preview_session_id: uuid.UUID
    apply_updates: bool = False
    confirm_permanent_override: bool = False
    selected_change_ids: list[str] = []


class ImportApplyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    audit_log_id: uuid.UUID
    inserted_count: int
    appended_purchases_count: int
    updated_count: int
    skipped_count: int
    permanent_override_confirmed: bool
    message: str
    created_at: datetime
