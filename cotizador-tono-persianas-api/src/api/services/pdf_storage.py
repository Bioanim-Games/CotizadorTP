"""Swappable PdfStorageProvider interface with private local disk implementation."""

from abc import ABC, abstractmethod
import hashlib
from pathlib import Path
import re

from api.core.config import get_settings
from api.core.errors import AppError

SAFE_SEGMENT = re.compile(r"[^A-Za-z0-9._-]+")


class PdfStorageProvider(ABC):
    provider_name: str

    @abstractmethod
    def save_pdf(self, relative_key: str, content: bytes) -> tuple[str, str, int]:
        """Store PDF bytes and return (storage_path, sha256_hex, size_bytes)."""

    @abstractmethod
    def read_pdf(self, storage_path: str) -> bytes:
        """Read PDF bytes from storage."""


class LocalDiskPdfStorage(PdfStorageProvider):
    """Stores PDFs privately in gitignored PDF_STORAGE_DIR (never committed to Git)."""

    provider_name = "LOCAL_DISK"

    def __init__(self, base_dir: Path | None = None) -> None:
        self.base_dir = (base_dir or get_settings().pdf_storage_path).resolve()
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def _safe_target(self, relative_key: str) -> Path:
        parts = [SAFE_SEGMENT.sub("_", p) for p in Path(relative_key).parts if p not in {"", ".", ".."}]
        if not parts:
            raise AppError("INVALID_STORAGE_KEY", "Nombre de archivo PDF inválido.", status_code=400)
        target = (self.base_dir.joinpath(*parts)).resolve()
        if not str(target).startswith(str(self.base_dir)):
            raise AppError("INVALID_STORAGE_KEY", "Ruta de almacenamiento PDF inválida.", status_code=400)
        return target

    def save_pdf(self, relative_key: str, content: bytes) -> tuple[str, str, int]:
        target = self._safe_target(relative_key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
        sha256_hex = hashlib.sha256(content).hexdigest()
        rel_path = str(target.relative_to(self.base_dir))
        return rel_path, sha256_hex, len(content)

    def read_pdf(self, storage_path: str) -> bytes:
        target = self._safe_target(storage_path)
        if not target.exists():
            raise AppError("PDF_NOT_FOUND", "El archivo PDF no se encontró en el almacenamiento local.", status_code=404)
        return target.read_bytes()


def get_pdf_storage() -> PdfStorageProvider:
    return LocalDiskPdfStorage()
