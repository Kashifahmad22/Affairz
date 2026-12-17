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


def _prelims_block(number, options=4, question="Synthetic question"):
    lines = [f"{number}. {question} {number}?"]
    lines += [f"({chr(97 + i)}) Synthetic option {chr(65 + i)}" for i in range(options)]
    return lines


def test_optionless_question_in_the_middle_does_not_swallow_later_ones():
    lines = _prelims_block(1) + ["2. Synthetic question two, options lost?"] + sum((_prelims_block(n) for n in (3, 4, 5)), [])
    questions = parse_prelims([_page("\n".join(lines))])
    assert [q.number for q in questions] == [1, 2, 3, 4, 5]
    second = questions[1]
    assert second.options == [] and second.confidence <= 0.2
    assert any(w.startswith("Q2: no options parsed") for w in second.warnings)
    assert "Synthetic question 3" not in (second.question_en or "")
    assert all(len(q.options) == 4 and not q.warnings for q in (questions[0], questions[2], questions[3], questions[4]))


def test_missing_number_in_prelims_is_reported_as_gap_without_merging():
    lines = _prelims_block(1) + _prelims_block(2) + _prelims_block(4)
    questions = parse_prelims([_page("\n".join(lines))])
    assert [q.number for q in questions] == [1, 2, 4]
    assert "Q4: numbering gap: expected 3 found 4" in questions[2].warnings


def test_missing_number_in_mains_does_not_merge_neighbours():
    text = "1. Synthetic mains one (8 marks, 125 words)\n2. Synthetic mains two (10 marks, 150 words)\n4. Synthetic mains four (15 marks, 200 words)"
    questions = parse_mains([_page(text)])
    assert [q.number for q in questions] == [1, 2, 4]
    assert "Q4: numbering gap: expected 3 found 4" in questions[2].warnings
    assert questions[1].marks == 10 and "four" not in questions[1].question_en
    assert (questions[2].marks, questions[2].word_limit) == (15, 200)


def test_three_option_question_is_flagged_and_not_merged():
    lines = _prelims_block(1, options=3) + _prelims_block(2)
    questions = parse_prelims([_page("\n".join(lines))])
    assert [q.number for q in questions] == [1, 2]
    assert "Q1: expected 4 or 5 options, found 3" in questions[0].warnings
    assert questions[1].warnings == []


def test_preamble_numbered_line_without_text_does_not_start_a_question():
    lines = ["Synthetic header", "1. ", "2. ---"] + _prelims_block(1)
    questions = parse_prelims([_page("\n".join(lines))])
    assert [q.number for q in questions] == [1]
    assert questions[0].warnings == []


def test_statement_items_do_not_start_questions_even_when_options_are_missing():
    lines = ["1. Synthetic question one with statements:", "1. Synthetic statement one", "2. Synthetic statement two", "3. Synthetic statement three"]
    questions = parse_prelims([_page("\n".join(lines + _prelims_block(2)))])
    assert [q.number for q in questions] == [1, 2]


def test_optionless_item_is_still_a_valid_document_with_placeholder_labels():
    lines = _prelims_block(1) + ["2. Synthetic question two, options lost?"]
    doc = build_document(parse_prelims([_page("\n".join(lines))]), PAPER, Path(__file__), None)
    assert validate_document(doc) == []
    assert doc["items"][1]["options"] == [{"label": c} for c in "ABCD"]
    assert doc["items"][1]["extractionConfidence"] <= 0.2


def _cli(args):
    from typer.testing import CliRunner

    from affairz_tools import cli

    return CliRunner().invoke(cli.app, args)


def _extract_args(pdf, out, *extra, stage="PRELIMS"):
    return ["pyq", "extract", str(pdf), "--year", "2024", "--stage", stage, "--paper-code", "GS1", "--held-on", "2024-01-01", *extra, "-o", str(out)]


def test_cli_prints_per_question_warnings_and_flagged_count(tmp_path):
    lines = _prelims_block(1) + ["2. Synthetic question two, options lost?"] + _prelims_block(4)
    pdf = _synthetic_pdf(tmp_path / "p.pdf", ["Synthetic fixture only"] + lines)
    result = _cli(_extract_args(pdf, tmp_path / "o.json"))
    assert result.exit_code == 0, result.output
    assert "Warning: Q2: no options parsed" in result.output
    assert "Warning: Q4: numbering gap: expected 3 found 4" in result.output
    assert "(2 flagged for review)" in result.output


def test_cli_does_not_flag_english_only_questions(tmp_path):
    pdf = _synthetic_pdf(tmp_path / "p.pdf", ["Synthetic fixture only"] + _prelims_block(1) + _prelims_block(2))
    result = _cli(_extract_args(pdf, tmp_path / "o.json"))
    assert result.exit_code == 0, result.output
    assert "Warning" not in result.output and "(0 flagged for review)" in result.output


def test_cli_ai_extractor_is_refused_cleanly(tmp_path, monkeypatch):
    monkeypatch.delenv("AI_PROVIDER", raising=False)
    pdf = _synthetic_pdf(tmp_path / "p.pdf", _prelims_block(1))
    result = _cli(_extract_args(pdf, tmp_path / "o.json", "--extractor", "ai"))
    assert result.exit_code == 1 and "AI_PROVIDER is none" in result.output and "Traceback" not in result.output


def test_cli_rejects_invalid_stage(tmp_path):
    pdf = _synthetic_pdf(tmp_path / "p.pdf", _prelims_block(1))
    result = _cli(_extract_args(pdf, tmp_path / "o.json", stage="CSAT"))
    assert result.exit_code == 1 and "--stage must be PRELIMS or MAINS" in result.output


def test_cli_corrupt_pdf_gives_clean_message(tmp_path):
    bad = tmp_path / "bad.pdf"
    bad.write_bytes(b"this is not a pdf, synthetic corrupt fixture")
    result = _cli(_extract_args(bad, tmp_path / "o.json"))
    assert result.exit_code == 1 and "Cannot read PDF" in result.output
    assert "Traceback" not in result.output and not (tmp_path / "o.json").exists()


KEY_PDF = ["Synthetic Answer Key - fixture only", "Series A", "1 (c)  2 (b)", "3 (a)", "Series B", "1 (d)  2 (a)", "3 (b)"]
FOUR = _prelims_block(1) + _prelims_block(2) + _prelims_block(3)


def test_cli_multi_series_key_requires_series(tmp_path):
    pdf = _synthetic_pdf(tmp_path / "p.pdf", ["Synthetic fixture only"] + FOUR)
    key = _synthetic_pdf(tmp_path / "k.pdf", KEY_PDF)
    result = _cli(_extract_args(pdf, tmp_path / "o.json", "--answer-key", str(key), "--key-kind", "FINAL"))
    assert result.exit_code == 1 and "A, B" in result.output and "--series" in result.output


def test_cli_multi_series_key_selects_series(tmp_path):
    pdf = _synthetic_pdf(tmp_path / "p.pdf", ["Synthetic fixture only"] + FOUR)
    key = _synthetic_pdf(tmp_path / "k.pdf", KEY_PDF)
    out = tmp_path / "o.json"
    result = _cli(_extract_args(pdf, out, "--answer-key", str(key), "--key-kind", "FINAL", "--series", "b"))
    assert result.exit_code == 0, result.output
    items = json.loads(out.read_text(encoding="utf-8"))["items"]
    assert [i["answerLabel"] for i in items] == ["D", "A", "B"]
    missing = _cli(_extract_args(pdf, out, "--answer-key", str(key), "--key-kind", "FINAL", "--series", "C"))
    assert missing.exit_code == 1 and "Series C not found" in missing.output


def test_cli_withdrawn_and_conflicting_answers_apply_no_label(tmp_path):
    pdf = _synthetic_pdf(tmp_path / "p.pdf", ["Synthetic fixture only"] + FOUR)
    key = _synthetic_pdf(tmp_path / "k.pdf", ["Synthetic Answer Key - fixture only", "1 (c)", "2 *", "3 (a)  3 (b)", "9 (a)"])
    out = tmp_path / "o.json"
    result = _cli(_extract_args(pdf, out, "--answer-key", str(key), "--key-kind", "FINAL"))
    assert result.exit_code == 0, result.output
    items = json.loads(out.read_text(encoding="utf-8"))["items"]
    assert items[0]["answerLabel"] == "C" and "answerLabel" not in items[1] and "answerLabel" not in items[2]
    assert "Q2: answer withdrawn/dropped in key" in result.output
    assert "Q3: conflicting answers in key" in result.output
    assert "[9]" in result.output  # key entry outside the extracted questions


def test_cli_no_ocr_skips_blank_pages_and_aborts_when_nothing_readable(tmp_path):
    from fpdf import FPDF

    pdf = FPDF()
    pdf.add_page()
    blank = tmp_path / "blank.pdf"
    pdf.output(str(blank))
    result = _cli(_extract_args(blank, tmp_path / "o.json", "--no-ocr"))
    assert result.exit_code == 1 and "No readable pages" in result.output and "page 1" in result.output


def test_cli_sparse_page_skipped_with_warning_when_ocr_unavailable(tmp_path, monkeypatch):
    from fpdf import FPDF

    from affairz_tools.pdf import ocr

    monkeypatch.setattr(ocr.shutil, "which", lambda name: None)
    doc = FPDF()
    doc.add_page()
    doc.add_page()
    doc.set_font("Helvetica", size=11)
    for line in ["Synthetic fixture only, not a real exam paper"] + FOUR:
        doc.multi_cell(0, 7, line, new_x="LMARGIN", new_y="NEXT")
    path = tmp_path / "two.pdf"
    doc.output(str(path))
    result = _cli(_extract_args(path, tmp_path / "o.json"))
    assert result.exit_code == 0, result.output
    assert "page 1: sparse text and OCR unavailable; page skipped" in result.output


def test_options_less_item_never_carries_an_answer_label():
    lines = _prelims_block(1) + ["2. Synthetic question two, options lost?"]
    notes = []
    doc = build_document(parse_prelims([_page("\n".join(lines))]), {**PAPER, "answerKeyKind": "FINAL"}, Path(__file__), {1: "A", 2: "B"}, notes)
    assert validate_document(doc) == []
    assert doc["items"][0]["answerLabel"] == "A"
    assert "answerLabel" not in doc["items"][1]
    assert notes == ["Q2: answer not applied, no options parsed"]


def test_cli_reports_answer_not_applied_for_optionless_question(tmp_path):
    pdf = _synthetic_pdf(tmp_path / "p.pdf", ["Synthetic fixture only"] + _prelims_block(1) + ["2. Synthetic question two, options lost?"])
    key = _synthetic_pdf(tmp_path / "k.pdf", ["Synthetic Answer Key - fixture only", "1 (a)", "2 (b)"])
    out = tmp_path / "o.json"
    result = _cli(_extract_args(pdf, out, "--answer-key", str(key), "--key-kind", "FINAL"))
    assert result.exit_code == 0, result.output
    assert "Q2: answer not applied, no options parsed" in result.output
    assert "answerLabel" not in json.loads(out.read_text(encoding="utf-8"))["items"][1]


def test_stray_numbered_line_inside_option_text_is_flagged():
    lines = _prelims_block(1) + _prelims_block(2) + ["3. Synthetic stray line folded into option text"] + _prelims_block(3)
    questions = parse_prelims([_page("\n".join(lines))])
    flagged = [q.number for q in questions if any("possible merged or misparsed text" in w for w in q.warnings)]
    assert flagged, [q.warnings for q in questions]


def test_question_with_missing_number_is_recovered_and_flagged():
    lines = _prelims_block(1) + ["Synthetic question two whose number was lost?"] + [f"({c}) Synthetic other option {c}" for c in "abcd"] + _prelims_block(3)
    questions = parse_prelims([_page("\n".join(lines))])
    assert [q.number for q in questions] == [1, 2, 3]
    assert not questions[0].warnings
    assert questions[1].question_en == "Synthetic question two whose number was lost?" and len(questions[1].options) == 4
    assert questions[1].warnings == ["Q2: question number not read; inferred from the order (check the paper)"]
    assert not questions[2].warnings


def test_missing_number_with_a_lowercase_stem_start_stays_folded_and_flagged():
    lines = _prelims_block(1) + ["synthetic fragment that cannot be told from a wrapped option"] + [f"({c}) Synthetic other option {c}" for c in "abcd"] + _prelims_block(3)
    questions = parse_prelims([_page("\n".join(lines))])
    assert "Q1: possible merged or misparsed text" in questions[0].warnings
    assert "Q3: numbering gap: expected 2 found 3" in questions[1].warnings


def test_legitimate_statement_list_and_clean_questions_are_not_flagged():
    questions = parse_prelims([_page(PRELIMS)])
    assert not any("misparsed" in w for q in questions for w in q.warnings)


def test_cli_warns_about_unrecognised_key_lines_and_short_key(tmp_path):
    pdf = _synthetic_pdf(tmp_path / "p.pdf", ["Synthetic fixture only"] + FOUR)
    key = _synthetic_pdf(tmp_path / "k.pdf", ["Synthetic Answer Key - fixture only", "1 (c)", "Paper 12-A", "2 (e)"])
    result = _cli(_extract_args(pdf, tmp_path / "o.json", "--answer-key", str(key), "--key-kind", "FINAL"))
    assert result.exit_code == 0, result.output
    assert "2 line(s) with digits not recognised as answers" in result.output and "'Paper 12-A'" in result.output
    assert "answer key has 1 entries but the paper has questions up to Q3" in result.output


def test_short_answer_key_page_with_entries_is_not_sent_to_ocr(tmp_path, monkeypatch):
    from affairz_tools.pdf import ocr

    def boom(*args, **kwargs):
        raise AssertionError("OCR must not run for a key page that has entries")

    monkeypatch.setattr(ocr.shutil, "which", boom)
    pdf = _synthetic_pdf(tmp_path / "p.pdf", ["Synthetic fixture only, not a real exam paper"] + FOUR)
    key = _synthetic_pdf(tmp_path / "k.pdf", ["1 (c)", "2 (b)", "3 (a)"])  # far below min_chars
    out = tmp_path / "o.json"
    result = _cli(_extract_args(pdf, out, "--answer-key", str(key), "--key-kind", "FINAL"))
    assert result.exit_code == 0, result.output
    assert [i["answerLabel"] for i in json.loads(out.read_text(encoding="utf-8"))["items"]] == ["C", "B", "A"]


def test_short_answer_key_page_with_no_entries_still_uses_ocr_path(tmp_path, monkeypatch):
    from affairz_tools.pdf import ocr

    monkeypatch.setattr(ocr.shutil, "which", lambda name: None)
    pdf = _synthetic_pdf(tmp_path / "p.pdf", ["Synthetic fixture only, not a real exam paper, this page is long enough"] + FOUR)
    key = _synthetic_pdf(tmp_path / "k.pdf", ["Synthetic"])
    result = _cli(_extract_args(pdf, tmp_path / "o.json", "--answer-key", str(key), "--key-kind", "FINAL"))
    assert result.exit_code == 1 and "No readable pages" in result.output


# --- real-layout robustness (synthetic text only) ---------------------------------------------------------

def _q(text):
    return parse_prelims([_page(text)])


def test_two_options_per_line():
    q = _q("1. Synthetic question?\n  (a) 2018      (b) 2017\n  (c) 2020      (d) 2019")[0]
    assert [(o.label, o.text_en) for o in q.options] == [("A", "2018"), ("B", "2017"), ("C", "2020"), ("D", "2019")]
    assert not q.warnings


def test_column_major_two_per_line_options_are_sorted():
    q = _q("1. Synthetic question?\n(a) Synthetic one (c) Synthetic three\n(b) Synthetic two (d) Synthetic four")[0]
    assert [(o.label, o.text_en) for o in q.options] == [("A", "Synthetic one"), ("B", "Synthetic two"), ("C", "Synthetic three"), ("D", "Synthetic four")]
    assert not q.warnings


def test_option_marker_without_space_and_wrapped_option_text():
    q = _q("1. Synthetic question?\n(a) Synthetic name(b) Synthetic other\n(c)Synthetic third\n(d) Synthetic fourth that wraps\n    onto a second line")[0]
    assert [o.text_en for o in q.options] == ["Synthetic name", "Synthetic other", "Synthetic third", "Synthetic fourth that wraps\nonto a second line"]


def test_fifth_option_is_accepted_without_warning():
    q = _q("1. Synthetic question?\n(a) one\n(b) two\n(c) three\n(d) four\n(e) Synthetic not attempted")[0]
    assert [o.label for o in q.options] == list("ABCDE") and not q.warnings and q.confidence == 0.6


def test_codes_grid_options_and_table_rows_are_not_options():
    text = (
        "1. Match List-I with List-II using the codes:\n"
        "   List-I          List-II\n"
        "   A. Synthetic a     1. Synthetic w\n"
        "   B. Synthetic b     2. Synthetic x\n"
        "   C. Synthetic c     3. Synthetic y\n"
        "   D. Synthetic d     4. Synthetic z\n"
        "   Codes:\n"
        "          A   B   C   D\n"
        "   (a)    4   2   1   3\n"
        "   (b)    3   1   4   2\n"
        "   (c)    3   4   1   2\n"
        "   (d)    2   3   4   1\n"
        "2. Synthetic next question?\n(a) one\n(b) two\n(c) three\n(d) four"
    )
    first, second = _q(text)
    assert [o.text_en for o in first.options] == ["4  2  1  3", "3  1  4  2", "3  4  1  2", "2  3  4  1"] and not first.warnings
    assert "A. Synthetic a" in first.question_en and second.number == 2


def test_statement_items_on_one_line_do_not_trigger_a_merge_warning():
    text = "1. Synthetic arrange these:\n1. Synthetic first  2. Synthetic second\n3. Synthetic third  4. Synthetic fourth\nSelect the correct answer from the codes:\n(a) 1, 2, 3, 4\n(b) 2, 1, 4, 3\n(c) 3, 4, 1, 2\n(d) 4, 3, 2, 1"
    q = _q(text)
    assert len(q) == 1 and not q[0].warnings


def test_question_numbered_like_a_statement_after_options_starts_a_new_question():
    text = "1. Synthetic with statements:\n1. Synthetic s1\n2. Synthetic s2\nCorrect?\n(a) a\n(b) b\n(c) c\n(d) d\n3. Synthetic third question?\n(a) a\n(b) b\n(c) c\n(d) d"
    assert [q.number for q in _q(text)] == [1, 3]


def test_assertion_reason_wrapped_line_is_not_option_a():
    text = (
        "1. Given below are two statements, one is labelled as Assertion\n"
        "(A) and the other as Reason (R). Select using the codes:\n"
        "(a) Both (A) and (R) are true\n(b) (A) is false\n(c) (A) is true\n(d) (R) is true"
    )
    q = _q(text)[0]
    assert [o.label for o in q.options] == list("ABCD") and not q.warnings
    assert "Reason (R)" in q.question_en


def test_empty_option_text_is_flagged():
    q = _q("1. Synthetic formula question?\n(a)\n(b) Synthetic b\n(c)\n(d) Synthetic d")[0]
    assert any("option text is empty for A, C" in w for w in q.warnings)


def test_ocr_confidence_of_the_page_is_used():
    page = PageText(1, "1. Synthetic q?\n(a) a\n(b) b\n(c) c\n(d) d", "OCR", ocr_confidence=0.9)
    assert parse_prelims([page], english_only=True)[0].confidence == 0.9
