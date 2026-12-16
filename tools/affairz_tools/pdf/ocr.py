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


def render_pages_png(pdf: Path, dpi: int = 200):
    """Yield (1-based page number, PNG bytes) for every page. Needs poppler."""
    import io

    from pdf2image import convert_from_path, pdfinfo_from_path
    from pdf2image.exceptions import PDFInfoNotInstalledError

    try:
        count = int(pdfinfo_from_path(str(pdf))["Pages"])
        for number in range(1, count + 1):
            images = convert_from_path(str(pdf), dpi=dpi, first_page=number, last_page=number)
            if images:
                buffer = io.BytesIO()
                images[0].save(buffer, format="PNG")
                yield number, buffer.getvalue()
    except PDFInfoNotInstalledError as error:
        raise OcrUnavailable(f"poppler not found on PATH. {INSTALL_HINT}") from error
