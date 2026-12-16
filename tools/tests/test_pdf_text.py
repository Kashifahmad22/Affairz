import shutil
from pathlib import Path

import pytest
from fpdf import FPDF

from affairz_tools.pdf import ocr
from affairz_tools.pdf.text import page_texts


def _text_pdf(path: Path) -> Path:
    pdf = FPDF()
    for n in (1, 2):
        pdf.add_page()
        pdf.set_font("Helvetica", size=12)
        pdf.multi_cell(0, 8, f"Synthetic test page {n}. This is synthetic text for extraction tests only.")
    pdf.output(str(path))
    return path


def test_page_texts_reads_generated_pdf(tmp_path):
    pages = page_texts(_text_pdf(tmp_path / "synthetic.pdf"))
    assert [p.number for p in pages] == [1, 2]
    assert all(p.method == "PDF_TEXT" for p in pages)
    assert "Synthetic test page 2" in pages[1].text


def test_ocr_unavailable_raises_clear_error(monkeypatch, tmp_path):
    monkeypatch.setattr(ocr.shutil, "which", lambda name: None)
    with pytest.raises(ocr.OcrUnavailable, match="tesseract"):
        ocr.ocr_page(_text_pdf(tmp_path / "s.pdf"), 1)


def test_blank_page_without_ocr_returns_empty_text(tmp_path):
    pdf = FPDF()
    pdf.add_page()
    pdf.output(str(tmp_path / "blank.pdf"))
    pages = page_texts(tmp_path / "blank.pdf", ocr=False)
    assert pages[0].text.strip() == "" and pages[0].method == "PDF_TEXT"


@pytest.mark.skipif(not (shutil.which("tesseract") and shutil.which("pdftoppm")), reason="tesseract and/or poppler not installed; OCR path not exercised")
def test_scanned_page_falls_back_to_ocr(tmp_path):
    from PIL import Image, ImageDraw, ImageFont

    image = Image.new("RGB", (1200, 400), "white")
    draw = ImageDraw.Draw(image)
    draw.text((40, 100), "Synthetic scanned page for OCR test only", fill="black", font=ImageFont.load_default(size=48))
    path = tmp_path / "scan.pdf"
    image.save(path, "PDF")
    pages = page_texts(path, lang="eng")
    assert pages[0].method == "OCR"
    assert "Synthetic" in pages[0].text
