from pathlib import Path

from affairz_tools.csv_import import pyq_csv_to_document
from affairz_tools.schema import validate_document

SHA = "a" * 64
PAPER = {"year": 2024, "stage": "PRELIMS", "paperCode": "GS1", "heldOn": "2024-01-01", "answerKeyKind": "NONE"}


def _doc(**item):
    base = {"questionNumber": 1, "format": "SINGLE_CORRECT", "extractionMethod": "MANUAL"}
    base.update(item)
    return {"formatVersion": 1, "kind": "PYQ", "paper": dict(PAPER), "items": [base]}


def test_valid_minimal_pyq_document():
    assert validate_document(_doc(questionEn="Synthetic question")) == []


def test_reports_item_path_for_bad_answer_label():
    doc = _doc(questionEn="Synthetic question")
    doc["items"] += [dict(doc["items"][0], questionNumber=2), dict(doc["items"][0], questionNumber=3), dict(doc["items"][0], questionNumber=4, marks=-1)]
    errors = validate_document(doc)
    assert any(e.startswith("items.3.marks:") for e in errors), errors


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
    doc = pyq_csv_to_document(p, dict(PAPER))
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
