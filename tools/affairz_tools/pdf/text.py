from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

from pypdf import PdfReader

from .ocr import OcrUnavailable, ocr_page


@dataclass(frozen=True)
class PageText:
    number: int  # 1-based
    text: str
    method: Literal["PDF_TEXT", "OCR"]


def page_texts(pdf: Path, ocr: bool = True, min_chars: int = 40, lang: str = "hin+eng") -> list[PageText]:
    """Read each page's text layer; pages with fewer than min_chars characters fall back to OCR.

    Raises OcrUnavailable when a page needs OCR and Tesseract/Poppler are missing.
    """
    reader = PdfReader(str(pdf))
    pages: list[PageText] = []
    for index, page in enumerate(reader.pages, start=1):
        text = page.extract_text() or ""
        if ocr and len(text.strip()) < min_chars:
            pages.append(PageText(index, ocr_page(pdf, index, lang=lang), "OCR"))
        else:
            pages.append(PageText(index, text, "PDF_TEXT"))
    return pages


def read_pages(pdf: Path, ocr: bool = True, min_chars: int = 40, lang: str = "hin+eng", keep_text: Callable[[str], bool] | None = None) -> tuple[list[PageText], list[str]]:
    """Like page_texts, but a sparse page that cannot be read is skipped and named in a warning.

    A sparse page is skipped when OCR is disabled and it has no text, or when OCR is unavailable.
    keep_text(text) -> True keeps a short page as its text layer (e.g. an answer-key page that holds entries).
    Returns (readable pages, warnings); the caller decides what to do when no page is readable.
    """
    reader = PdfReader(str(pdf))
    pages: list[PageText] = []
    warnings: list[str] = []
    for index, page in enumerate(reader.pages, start=1):
        text = page.extract_text() or ""
        if len(text.strip()) >= min_chars or (keep_text is not None and keep_text(text)):
            pages.append(PageText(index, text, "PDF_TEXT"))
        elif not ocr:
            if text.strip():
                pages.append(PageText(index, text, "PDF_TEXT"))
            else:
                warnings.append(f"page {index}: no text layer and OCR is disabled; page skipped")
        else:
            try:
                pages.append(PageText(index, ocr_page(pdf, index, lang=lang), "OCR"))
            except OcrUnavailable as error:
                warnings.append(f"page {index}: sparse text and OCR unavailable; page skipped ({error})")
    return pages, warnings
