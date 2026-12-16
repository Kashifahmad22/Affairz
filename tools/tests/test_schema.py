from pathlib import Path

import pytest

from affairz_tools.csv_import import CsvImportError, pyq_csv_to_document
from affairz_tools.schema import validate_document

SHA = "a" * 64
PAPER = {"year": 2024, "stage": "PRELIMS", "paperCode": "GS1", "heldOn": "2024-01-01", "answerKeyKind": "NONE"}


def _doc(**item):
    base = {"questionNumber": 1, "format": "SINGLE_CORRECT", "extractionMethod": "MANUAL"}
    base.update(item)
    return {"formatVersion": 1, "kind": "PYQ", "paper": dict(PAPER), "items": [base]}


def test_valid_minimal_pyq_document():
    assert validate_document(_doc(questionEn="Synthetic question", options=[{"label": "A"}, {"label": "B"}])) == []


def test_reports_item_path_for_bad_answer_label():
    doc = _doc(questionEn="Synthetic question", options=[{"label": "A"}, {"label": "B"}], answerLabel="A")
    doc["items"].append(dict(doc["items"][0], questionNumber=2, answerLabel="Z"))
    errors = validate_document(doc)
    assert errors == ["items.1.answerLabel: answerLabel must be one of the option labels"]


def test_reports_schema_path_for_bad_marks():
    doc = _doc(questionEn="Synthetic question", options=[{"label": "A"}, {"label": "B"}])
    doc["items"].append(dict(doc["items"][0], questionNumber=2, marks=-1))
    assert any(e.startswith("items.1.marks:") for e in validate_document(doc))


def test_semantic_rules_mirror_api():
    two = [{"label": "A"}, {"label": "B"}]
    assert validate_document(_doc(questionEn="Synthetic")) == ["items.0.options: Expected 2 to 6 options"]
    assert any("unique" in e for e in validate_document(_doc(questionEn="Synthetic", options=[{"label": "A"}, {"label": "A"}])))
    assert validate_document(_doc(options=two)) == ["items.0.questionEn: questionEn or questionHi is required"]
    assert validate_document(_doc(questionHi="सिंथेटिक", options=two)) == []
    desc = _doc(questionEn="Synthetic", format="DESCRIPTIVE", options=two, answerLabel="A")
    desc["paper"]["stage"] = "MAINS"
    assert sorted(e.split(":")[0] for e in validate_document(desc)) == ["items.0.answerLabel", "items.0.options"]


def test_unknown_kind_is_explicit():
    assert validate_document({"kind": "X"}) == ["kind: kind must be PYQ or ARTICLE"]


def test_bad_answer_label_type_reports_path():
    errors = validate_document(_doc(answerLabel=5))
    assert any(e.startswith("items.0.answerLabel:") for e in errors), errors


HEADER = "question_number,page_number,format,question_en,question_hi,option_a_en,option_a_hi,option_b_en,option_b_hi,option_c_en,option_c_hi,option_d_en,option_d_hi,answer,marks,word_limit\n"


def test_csv_row_with_hindi_options_becomes_valid_item(tmp_path: Path):
    p = tmp_path / "q.csv"
    p.write_text(
        HEADER + "1,2,SINGLE_CORRECT,Synthetic question,सिंथेटिक प्रश्न,Opt A,विकल्प क,Opt B,विकल्प ख,,,,,B,,\n",
        encoding="utf-8",
    )
    doc = pyq_csv_to_document(p, dict(PAPER, answerKeyKind="FINAL"))
    item = doc["items"][0]
    assert item["extractionMethod"] == "MANUAL"
    assert item["answerLabel"] == "B"
    assert item["questionHi"] == "सिंथेटिक प्रश्न"
    assert [o["label"] for o in item["options"]] == ["A", "B"]
    assert item["options"][0]["textHi"] == "विकल्प क"
    assert validate_document(doc) == []


def test_csv_mains_row_has_no_options(tmp_path: Path):
    p = tmp_path / "m.csv"
    p.write_text(HEADER + "1,,DESCRIPTIVE,Synthetic mains question,,,,,,,,,,,15,250\n", encoding="utf-8")
    paper = dict(PAPER, stage="MAINS", paperCode="GS-M1")
    doc = pyq_csv_to_document(p, paper)
    item = doc["items"][0]
    assert "options" not in item and "answerLabel" not in item
    assert item["marks"] == 15 and item["wordLimit"] == 250
    assert validate_document(doc) == []


def test_csv_collects_row_errors_and_missing_columns(tmp_path: Path):
    p = tmp_path / "bad.csv"
    p.write_text(HEADER + "x,,SINGLE_CORRECT,Q,,,,,,,,,,,,\n2,,SINGLE_CORRECT,Q,,,,,,,,,,,ten,\n", encoding="utf-8")
    with pytest.raises(CsvImportError) as exc:
        pyq_csv_to_document(p, dict(PAPER))
    assert exc.value.errors == ["row 2 (question_number): not a whole number: 'x'", "row 3 (marks): not a whole number: 'ten'"]
    q = tmp_path / "nocol.csv"
    q.write_text("question_en\nQ\n", encoding="utf-8")
    with pytest.raises(CsvImportError, match="question_number, format"):
        pyq_csv_to_document(q, dict(PAPER))


def test_csv_normalises_answer_and_format_and_requires_kind(tmp_path: Path):
    p = tmp_path / "q.csv"
    p.write_text(HEADER + "1,,single_correct,Synthetic q,,A1,,B1,,,,,, b ,,\n", encoding="utf-8")
    with pytest.raises(CsvImportError, match="answer-key-kind"):
        pyq_csv_to_document(p, dict(PAPER))
    item = pyq_csv_to_document(p, dict(PAPER, answerKeyKind="FINAL"))["items"][0]
    assert item["answerLabel"] == "B" and item["format"] == "SINGLE_CORRECT"


def test_semantic_rule_mains_must_be_descriptive_and_prelims_cannot_be():
    mains = _doc(questionEn="Synthetic", options=[{"label": "A"}, {"label": "B"}])
    mains["paper"]["stage"] = "MAINS"
    assert validate_document(mains) == ["items.0.format: Mains questions must be DESCRIPTIVE"]
    mains["items"][0].update(format="DESCRIPTIVE", options=[])
    assert validate_document(mains) == []
    prelims = _doc(questionEn="Synthetic", format="DESCRIPTIVE")
    assert validate_document(prelims) == ["items.0.format: Prelims questions cannot be DESCRIPTIVE"]
