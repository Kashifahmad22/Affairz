import json

import pytest

from affairz_tools import cli
from affairz_tools.pdf import columns
from affairz_tools.pdf.text import LEGACY_HINDI_WARNING, PageText, read_pages
from affairz_tools.pyq.parse import parse_prelims
from columns_fixtures import LEGACY, two_column_pdf

from typer.testing import CliRunner


def _cli(*args):
    return CliRunner().invoke(cli.app, list(args))


def _extract(pdf, out, *extra):
    return _cli("pyq", "extract", str(pdf), "--year", "2024", "--stage", "PRELIMS", "--paper-code", "GS1", "--held-on", "1900-01-01", *extra, "-o", str(out))


def test_gutter_found_on_two_column_page_and_not_on_single_column(tmp_path):
    two = columns.read_page_words(two_column_pdf(tmp_path / "two.pdf"))[0]
    start, end = columns.find_gutter(two.words, two.width)
    assert 0.3 * two.width < start < end < 0.7 * two.width
    words = [columns.Word(10 + (i % 60) * 9.5, 10 + (i // 60) * 8, 18 + (i % 60) * 9.5, 16 + (i // 60) * 8, "x") for i in range(240)]
    assert columns.find_gutter(words, 595) is None  # text running across the middle has no gutter


def test_english_right_column_is_read_on_its_own(tmp_path):
    pages, warnings = read_pages(two_column_pdf(tmp_path / "bi.pdf", english="right"))
    assert "Synthetic question 1 about" in pages[0].text
    assert "Synthetic question 7 about" in pages[1].text
    assert "ladsr" not in pages[0].text and "Lo;aHkw" not in pages[0].text  # the legacy column is not mixed in
    assert [p.method for p in pages] == ["PDF_TEXT", "PDF_TEXT"]
    assert pages[0].hindi_text is None
    assert warnings == [LEGACY_HINDI_WARNING]


def test_english_left_column_is_read_in_auto_mode(tmp_path):
    pages, warnings = read_pages(two_column_pdf(tmp_path / "bi.pdf", english="left"))
    assert "Synthetic question 1 about" in pages[0].text and "ladsr" not in pages[0].text
    assert warnings == [LEGACY_HINDI_WARNING]


def test_explicit_column_choice_overrides_auto(tmp_path):
    pdf = two_column_pdf(tmp_path / "bi.pdf", english="right")
    pages, _ = read_pages(pdf, english_column="left")
    assert "ladsr" in pages[0].text and "Synthetic question" not in pages[0].text
    with pytest.raises(ValueError):
        read_pages(pdf, english_column="middle")


def test_footer_page_number_is_not_read_as_text(tmp_path):
    pages, _ = read_pages(two_column_pdf(tmp_path / "bi.pdf"))
    assert pages[0].text.rstrip().splitlines()[-1].strip().startswith("(c) Synthetic gamma")


def test_single_column_pdf_is_unchanged(tmp_path):
    from test_pyq_parse import _synthetic_pdf

    pdf = _synthetic_pdf(tmp_path / "one.pdf", ["1. Synthetic question one?", "(a) Synthetic A", "(b) Synthetic B", "(c) Synthetic C", "(d) Synthetic D"] * 4)
    pages, warnings = read_pages(pdf)
    assert "1. Synthetic question one?" in pages[0].text and warnings == []


def test_legacy_hindi_detection():
    legacy = " ".join(LEGACY)
    assert columns.looks_legacy_hindi(legacy)
    english = "Which of the following statements about the Synthetic Committee is correct? Select the answer using the code given below."
    assert not columns.looks_legacy_hindi(english)
    assert not columns.looks_legacy_hindi("राष्ट्रीय स्वच्छ वायु कार्यक्रम केंद्र सरकार द्वारा किस वर्ष प्रारंभ किया गया है यह एक संश्लेषित वाक्य है")
    assert not columns.looks_legacy_hindi("short")


def test_letter_spaced_words_are_joined_but_code_headers_are_not():
    assert columns.despace("1. I n t e r n a t i o n a l Monetary Fund") == "1. International Monetary Fund"
    assert columns.despace("Codes: A B C D") == "Codes: A B C D"


def test_cli_extracts_english_only_and_never_imports_legacy_text(tmp_path):
    pdf = two_column_pdf(tmp_path / "bi.pdf")
    out = tmp_path / "o.json"
    result = _extract(pdf, out)
    assert result.exit_code == 0, result.output
    assert "Hindi column not extracted (legacy font); English only" in result.output
    doc = json.loads(out.read_text(encoding="utf-8"))
    assert len(doc["items"]) == 12
    assert [i["questionNumber"] for i in doc["items"]] == list(range(1, 13))
    assert all(len(i["options"]) == 4 and "questionHi" not in i for i in doc["items"])
    assert all("textHi" not in o for i in doc["items"] for o in i["options"])
    assert "ladsr" not in out.read_text(encoding="utf-8")
    assert "(0 flagged for review)" in result.output  # English-only extraction is not penalised for the missing Hindi


def test_cli_english_column_flag(tmp_path):
    pdf = two_column_pdf(tmp_path / "bi.pdf", english="left")
    assert _extract(pdf, tmp_path / "a.json", "--english-column", "left").exit_code == 0
    bad = _extract(pdf, tmp_path / "b.json", "--english-column", "centre")
    assert bad.exit_code == 1 and "--english-column must be auto, left or right" in bad.output and "Traceback" not in bad.output


def test_unicode_hindi_column_is_merged_by_question_number():
    pages = [PageText(1, "1. Synthetic question?\n(a) Synthetic A\n(b) Synthetic B\n(c) Synthetic C\n(d) Synthetic D", "PDF_TEXT",
                      hindi_text="१. संश्लेषित प्रश्न?\n(a) विकल्प क\n(b) विकल्प ख\n(c) विकल्प ग\n(d) विकल्प घ")]
    q = parse_prelims(pages)[0]
    assert q.question_en == "Synthetic question?" and q.question_hi == "संश्लेषित प्रश्न?"
    assert q.options[1].text_en == "Synthetic B" and q.options[1].text_hi == "विकल्प ख"
    assert q.confidence == 1.0


def test_a_devanagari_watermark_does_not_turn_legacy_text_into_a_hindi_column():
    watermark = " ".join(LEGACY) + " दृष्टि Vision"
    assert columns.has_devanagari(watermark) and not columns.is_unicode_hindi(watermark)
    assert columns.looks_legacy_hindi(watermark)
    assert columns.is_unicode_hindi("राष्ट्रीय स्वच्छ वायु कार्यक्रम केंद्र सरकार द्वारा")


def test_page_number_at_the_foot_of_a_page_is_not_added_to_the_last_option():
    pages = [PageText(1, "1. Synthetic question?\n(a) one\n(b) two\n(c) three\n(d) four\n38", "PDF_TEXT")]
    assert parse_prelims(pages, english_only=True)[0].options[-1].text_en == "four"
