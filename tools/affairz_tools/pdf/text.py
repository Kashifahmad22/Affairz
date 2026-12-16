from dataclasses import dataclass
from pathlib import Path
from typing import Literal

from pypdf import PdfReader

from .ocr import ocr_page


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
