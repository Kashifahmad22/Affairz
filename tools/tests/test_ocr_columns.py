import json
import shutil

import pytest

from affairz_tools import cli
from affairz_tools.pdf import ocr
from affairz_tools.pdf.text import SCANNED_HINDI_WARNING, read_pages
from affairz_tools.pyq.parse import parse_prelims
from columns_fixtures import scanned_two_column_pdf

from typer.testing import CliRunner

needs_ocr = pytest.mark.skipif(not (shutil.which("tesseract") and shutil.which("pdftoppm")), reason="tesseract and/or poppler not installed; OCR path not exercised")


def test_remove_rules_erases_boxes_but_keeps_letters():
    from PIL import Image, ImageDraw, ImageFont

    image = Image.new("L", (600, 200), 255)
    draw = ImageDraw.Draw(image)
    draw.rectangle([20, 20, 400, 100], outline=0, width=5)  # a hand-drawn box
    draw.text((30, 120), "Synthetic", fill=0, font=ImageFont.load_default(size=40))
    cleaned = ocr.remove_rules(image)
    assert cleaned.getpixel((200, 21)) == 255 and cleaned.getpixel((21, 60)) == 255  # box strokes gone
    assert cleaned.crop((30, 120, 250, 170)).getextrema()[0] < 100  # text survives


@needs_ocr
def test_ink_gutter_and_image_backed_page_detection(tmp_path):
    pdf = scanned_two_column_pdf(tmp_path / "scan.pdf", pages=1)
    assert ocr.image_backed_pages(pdf) == {1}
    start, end = ocr.find_ink_gutter(ocr.render_gray(pdf, 1))
    assert 0.38 < start < end < 0.62


@needs_ocr
@pytest.mark.parametrize("english", ["left", "right"])
def test_scanned_english_column_is_cropped_before_ocr(tmp_path, english):
    pdf = scanned_two_column_pdf(tmp_path / "scan.pdf", english=english)
    pages, warnings = read_pages(pdf)
    assert [p.method for p in pages] == ["OCR", "OCR"]
    first = pages[0].text
    assert "Synthetic question 1" in first and "Synthetic question 5" in pages[1].text
    assert "ladsr" not in first and "Lo;aHkw" not in first  # the other column never reaches the question text
    assert "SYN-1-23" not in first and "24712371" not in first  # booklet code and watermark number are dropped
    assert pages[0].hindi_text is None and 0.3 < pages[0].ocr_confidence <= 1.0
    assert SCANNED_HINDI_WARNING in warnings


@needs_ocr
def test_circled_answer_is_not_imported_as_an_answer(tmp_path):
    pdf = scanned_two_column_pdf(tmp_path / "scan.pdf")
    out = tmp_path / "o.json"
    result = CliRunner().invoke(cli.app, ["pyq", "extract", str(pdf), "--year", "2024", "--stage", "PRELIMS", "--paper-code", "GS1", "--held-on", "1900-01-01", "-o", str(out)])
    assert result.exit_code == 0, result.output
    doc = json.loads(out.read_text(encoding="utf-8"))
    assert doc["paper"]["answerKeyKind"] == "NONE"
    assert not any("answerLabel" in item for item in doc["items"])
    first = doc["items"][0]
    assert first["extractionMethod"] == "OCR" and 0 < first["extractionConfidence"] <= 1
    assert [o["label"] for o in first["options"]] == list("ABCD")
    assert "delta" in first["options"][3]["textEn"]  # the boxed option is still read as text, not as the answer
    assert "|" not in first["options"][3]["textEn"]
    assert "Hindi column not extracted (scanned page); English only" in result.output


def test_ocr_option_markers_are_repaired_in_sequence():
    from affairz_tools.pdf.text import PageText

    text = "1. Synthetic question?\nja) Synthetic one (b) Synthetic two\n(6) Synthetic three\nfe} Synthetic four"
    q = parse_prelims([PageText(1, text, "OCR", ocr_confidence=0.9)], english_only=True)[0]
    assert [o.label for o in q.options] == list("ABCD")
    assert [o.text_en for o in q.options] == ["Synthetic one", "Synthetic two", "Synthetic three", "Synthetic four"]
    assert not q.warnings


def test_ocr_inline_marker_misread_as_an_earlier_label_is_the_missing_one():
    from affairz_tools.pdf.text import PageText

    text = "1. Synthetic question?\n(a) Synthetic one (b) Synthetic two\n(c) Synthetic three (a) Synthetic four"
    q = parse_prelims([PageText(1, text, "OCR", ocr_confidence=0.9)], english_only=True)[0]
    assert [(o.label, o.text_en) for o in q.options] == [("A", "Synthetic one"), ("B", "Synthetic two"), ("C", "Synthetic three"), ("D", "Synthetic four")]
    assert not q.warnings


def _synthetic_page(angle: float):
    from PIL import Image, ImageDraw, ImageFont

    image = Image.new("L", (900, 1100), 250)
    draw = ImageDraw.Draw(image)
    font = ImageFont.load_default(size=28)
    for row in range(18):
        draw.text((80, 90 + row * 52), "Synthetic line of body text for a skew test", fill=10, font=font)
    return image.rotate(angle, resample=Image.BICUBIC, fillcolor=250)


@pytest.mark.parametrize("angle", [-3.0, 0.0, 2.2])
def test_estimate_skew_finds_the_tilt_and_deskew_levels_the_page(angle):
    tilted = _synthetic_page(angle)
    assert abs(ocr.estimate_skew(tilted) - (-angle)) < 0.5  # PIL: positive = turn the page counter-clockwise
    level = ocr.deskew(tilted)
    assert abs(ocr.estimate_skew(level)) < 0.5


def test_blank_page_is_not_rotated():
    from PIL import Image

    blank = Image.new("L", (400, 500), 250)
    assert ocr.estimate_skew(blank) == 0.0 and ocr.deskew(blank) is blank


def test_binarize_drops_faint_show_through_and_keeps_print():
    from PIL import Image

    image = Image.new("L", (100, 40), 248)
    image.paste(20, (5, 5, 30, 15))  # printed text
    image.paste(170, (50, 5, 80, 15))  # faint ink from the other side of the leaf
    out = ocr.binarize(image)
    assert set(out.get_flattened_data() if hasattr(out, "get_flattened_data") else out.getdata()) == {0, 255}
    assert out.getpixel((10, 10)) == 0 and out.getpixel((60, 10)) == 255


def test_lone_question_number_is_put_back_in_front_of_its_line():
    records = [
        {"words": ["With", "reference", "to", "Synthetic"], "indices": [], "top": 100, "bottom": 140, "left": 200, "text": "With reference to Synthetic"},
        {"words": ["141."], "indices": [], "top": 108, "bottom": 140, "left": 120, "text": "141."},
        {"words": ["Next", "line"], "indices": [], "top": 160, "bottom": 200, "left": 200, "text": "Next line"},
    ]
    merged = ocr._attach_lone_numbers(records)
    assert [r["text"] for r in sorted(merged, key=lambda r: r["top"])] == ["141. With reference to Synthetic", "Next line"]


def test_ocr_code_rows_with_glued_or_empty_markers_keep_four_options():
    from affairz_tools.pdf.text import PageText

    text = "1. Synthetic match the list.\nA. Synthetic one 1. Synthetic alpha\nCode :\nA B Cc D\n(a) 4 2 3 1\n(b)2 4 1 3\n()2 4 3 1\n(d)4 2 1 3"
    q = parse_prelims([PageText(1, text, "OCR", ocr_confidence=0.9)], english_only=True)[0]
    assert [o.label for o in q.options] == list("ABCD")
    assert [o.text_en for o in q.options] == ["4 2 3 1", "2 4 1 3", "2 4 3 1", "4 2 1 3"]


def test_ocr_pen_stroke_beside_an_option_marker_reads_as_the_next_label():
    from affairz_tools.pdf.text import PageText

    text = "1. Synthetic question?\n(a) Synthetic one (b) Synthetic two\n(c) Synthetic three (J) Synthetic four"
    q = parse_prelims([PageText(1, text, "OCR", ocr_confidence=0.9)], english_only=True)[0]
    assert [(o.label, o.text_en) for o in q.options] == [("A", "Synthetic one"), ("B", "Synthetic two"), ("C", "Synthetic three"), ("D", "Synthetic four")]
