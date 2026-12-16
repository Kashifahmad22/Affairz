import shutil
from pathlib import Path


class OcrUnavailable(RuntimeError):
    """Tesseract or Poppler is not installed, so scanned pages cannot be read."""


INSTALL_HINT = (
    "OCR needs the system packages tesseract (with Hindi data) and poppler. "
    "Debian/Ubuntu: apt-get install tesseract-ocr tesseract-ocr-hin tesseract-ocr-eng poppler-utils. "
    "macOS: brew install tesseract tesseract-lang poppler."
)


def ocr_page(pdf: Path, number: int, lang: str = "hin+eng") -> str:
    """OCR one 1-based page of a PDF."""
    if shutil.which("tesseract") is None:
        raise OcrUnavailable(f"tesseract not found on PATH. {INSTALL_HINT}")
    import pytesseract
    from pdf2image import convert_from_path
    from pdf2image.exceptions import PDFInfoNotInstalledError

    try:
        images = convert_from_path(str(pdf), dpi=300, first_page=number, last_page=number)
    except PDFInfoNotInstalledError as error:
        raise OcrUnavailable(f"poppler not found on PATH. {INSTALL_HINT}") from error
    if not images:
        return ""
    try:
        return pytesseract.image_to_string(images[0], lang=lang)
    except pytesseract.TesseractError as error:
        raise OcrUnavailable(f"tesseract failed for language {lang!r} ({error}). {INSTALL_HINT}") from error
