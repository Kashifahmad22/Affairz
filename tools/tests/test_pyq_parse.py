import json
from pathlib import Path

import pytest

from affairz_tools.pdf.text import PageText
from affairz_tools.pyq.build import build_document
from affairz_tools.pyq.parse import ParsedOption, ParsedQuestion, parse_mains, parse_prelims
from affairz_tools.schema import validate_document

PRELIMS = """Synthetic Prelims Paper
1. Synthetic question one?
(a) Synthetic option A
(b) Synthetic option B
(c) Synthetic option C
(d) Synthetic option D
2. Synthetic question two with statements:
1. Synthetic statement one
2. Synthetic statement two
Which is correct?
(a) 1 only
(b) 2 only
(c) Both
(d) Neither"""

PAPER = {"year": 2024, "stage": "PRELIMS", "paperCode": "GS1", "heldOn": "2024-01-01", "answerKeyKind": "NONE"}


def _page(text, method="PDF_TEXT", number=1):
    return PageText(number=number, text=text, method=method)


def test_parses_four_option_prelims_question():
    questions = parse_prelims([_page(PRELIMS)])
    assert [q.number for q in questions] == [1, 2]
    first = questions[0]
    assert first.question_en == "Synthetic question one?"
    assert [o.label for o in first.options] == ["A", "B", "C", "D"]
    assert first.options[2].text_en == "Synthetic option C"
    assert first.page == 1 and first.method == "PDF_TEXT"
    assert first.confidence == 0.6  # no Hindi text: 1.0 * 0.6


def test_statement_lines_are_not_new_questions():
    second = parse_prelims([_page(PRELIMS)])[1]
    assert "Synthetic statement two" in second.question_en
    assert len(second.options) == 4


def test_confidence_drops_for_missing_language_and_ocr():
    text = "१. संश्लेषित प्रश्न?\n(a) विकल्प क\n(b) विकल्प ख\n(c) विकल्प ग\n(d) विकल्प घ"
    q = parse_prelims([_page(text, method="OCR")])[0]
    assert q.method == "OCR"
    assert q.question_hi and q.question_en is None
    assert q.confidence == 0.42


def test_confidence_drops_for_wrong_option_count():
    q = parse_prelims([_page("1. Synthetic q?\n(a) one\n(b) two")])[0]
    assert q.confidence == round(1.0 * 0.5 * 0.6, 2)


def test_bilingual_question_and_options():
    text = "1. Synthetic question?\nसंश्लेषित प्रश्न?\n(a) Synthetic A\nसंश्लेषित क\n(b) Synthetic B\n(c) Synthetic C\n(d) Synthetic D"
    q = parse_prelims([_page(text)])[0]
    assert q.question_en == "Synthetic question?" and q.question_hi == "संश्लेषित प्रश्न?"
    assert q.options[0].text_en == "Synthetic A" and q.options[0].text_hi == "संश्लेषित क"
    assert q.confidence == 1.0


def test_parses_mains_marks_and_word_limit():
    text = "1. Synthetic mains question? (8 marks, 125 words)\n2. Synthetic second question (10 अंक, 150 शब्द)"
    questions = parse_mains([_page(text)])
    assert [q.number for q in questions] == [1, 2]
    assert (questions[0].marks, questions[0].word_limit) == (8, 125)
    assert (questions[1].marks, questions[1].word_limit) == (10, 150)
    assert questions[0].options == []


def test_build_document_validates_and_never_invents_answers():
    questions = parse_prelims([_page(PRELIMS)])
    file = Path(__file__)
    doc = build_document(questions, {**PAPER, "answerKeyKind": "PROVISIONAL"}, file, {1: "C"})
    assert validate_document(doc) == []
    assert doc["items"][0]["answerLabel"] == "C"
    assert "answerLabel" not in doc["items"][1]
    assert doc["items"][0]["format"] == "SINGLE_CORRECT"
    assert doc["items"][0]["extractionMethod"] == "PDF_TEXT"
    assert len(doc["file"]["sha256"]) == 64 and doc["file"]["name"] == file.name
    assert json.dumps(doc)


def test_build_document_ignores_key_label_the_question_lacks():
    q = ParsedQuestion(1, 1, "Synthetic q", None, [ParsedOption("A", "x", None), ParsedOption("B", "y", None)], None, None, "PDF_TEXT", 0.6)
    doc = build_document([q], {**PAPER, "answerKeyKind": "FINAL"}, Path(__file__), {1: "D"})
    assert "answerLabel" not in doc["items"][0]


def test_build_mains_is_descriptive_and_valid():
    questions = parse_mains([_page("1. Synthetic mains question? (8 marks, 125 words)")])
    paper = {**PAPER, "stage": "MAINS", "paperCode": "GS1M"}
    doc = build_document(questions, paper, Path(__file__), None)
    assert validate_document(doc) == []
    item = doc["items"][0]
    assert item["format"] == "DESCRIPTIVE" and item["marks"] == 8 and item["wordLimit"] == 125
    assert "options" not in item or item["options"] == []


def test_build_rejects_key_without_key_kind():
    q = parse_prelims([_page(PRELIMS)])
    with pytest.raises(ValueError):
        build_document(q, PAPER, Path(__file__), {1: "A"})


def _synthetic_pdf(path, lines):
    from fpdf import FPDF

    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Helvetica", size=11)
    for line in lines:
        pdf.multi_cell(0, 7, line, new_x="LMARGIN", new_y="NEXT")
    pdf.output(str(path))
    return path


def test_cli_extract_prelims_with_answer_key(tmp_path):
    from typer.testing import CliRunner

    from affairz_tools import cli

    paper = _synthetic_pdf(tmp_path / "paper.pdf", ["Synthetic Prelims Paper - fixture only, not a real exam"] + PRELIMS.splitlines()[1:])
    key = _synthetic_pdf(tmp_path / "key.pdf", ["Synthetic Answer Key - fixture only, not real answers", "1 (c)", "2-b"])
    out = tmp_path / "out.json"
    args = ["pyq", "extract", str(paper), "--year", "2024", "--stage", "PRELIMS", "--paper-code", "GS1", "--held-on", "2024-01-01",
            "--answer-key", str(key), "--key-kind", "PROVISIONAL", "-o", str(out)]
    result = CliRunner().invoke(cli.app, args)
    assert result.exit_code == 0, result.output
    doc = json.loads(out.read_text(encoding="utf-8"))
    assert [i.get("answerLabel") for i in doc["items"]] == ["C", "B"]
    assert doc["paper"]["answerKeyKind"] == "PROVISIONAL" and len(doc["paper"]["answerKeySha256"]) == 64


def test_cli_extract_requires_key_kind_with_key(tmp_path):
    from typer.testing import CliRunner

    from affairz_tools import cli

    pdf = _synthetic_pdf(tmp_path / "p.pdf", PRELIMS.splitlines())
    args = ["pyq", "extract", str(pdf), "--year", "2024", "--stage", "PRELIMS", "--paper-code", "GS1", "--held-on", "2024-01-01",
            "--answer-key", str(pdf), "-o", str(tmp_path / "o.json")]
    result = CliRunner().invoke(cli.app, args)
    assert result.exit_code == 1 and "--key-kind" in result.output
