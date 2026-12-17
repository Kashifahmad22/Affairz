import csv
import json
import re
from pathlib import Path

from affairz_tools.pyq.key_review import ReviewQuestion, build_review_html, load_review_questions

JPEG = b"\xff\xd8\xff\xe0synthetic-jpeg-bytes"


def q(number, page, answer="", status="blank", stem="Synthetic stem", note="", compare=None):
    return ReviewQuestion(number=number, page=page, answer=answer, status=status, stem=stem, note=note, compare=compare or {})


def test_page_images_are_embedded_and_nothing_is_fetched():
    html = build_review_html("Synthetic key", {2: JPEG, 3: JPEG}, [q(2, 2), q(3, 3)], missing=[], compare_labels=[])
    assert html.count("data:image/jpeg;base64,") == 2
    assert not re.search(r"(src|href)=[\"']https?://", html)
    assert "<script src" not in html


def test_every_question_gets_options_a_to_d_and_unknown():
    html = build_review_html("t", {2: JPEG}, [q(7, 2)], missing=[], compare_labels=[])
    for letter in "ABCD":
        assert f'name="q7" value="{letter}"' in html
    assert 'name="q7" value=""' in html


def test_confident_rows_are_prefilled_and_guesses_are_not_counted_until_clicked():
    html = build_review_html("t", {2: JPEG}, [q(1, 2, "C", "confident"), q(2, 2, "B", "one-column")], missing=[], compare_labels=[])
    assert 'data-q="1" data-status="confident" data-guess="C"' in html
    assert 'data-q="2" data-status="one-column" data-guess="B"' in html


def test_text_from_the_scan_is_escaped():
    html = build_review_html("<b>x</b>", {2: JPEG}, [q(1, 2, stem="<script>alert(1)</script> & more")], missing=[], compare_labels=[])
    assert "<script>alert(1)</script>" not in html
    assert "&lt;script&gt;alert(1)&lt;/script&gt; &amp; more" in html
    assert "<b>x</b>" not in html


def test_missing_numbers_appear_on_the_pages_around_them_once_each():
    html = build_review_html("t", {2: JPEG, 3: JPEG}, [q(2, 2), q(4, 3)], missing=[3], compare_labels=[])
    assert len(re.findall(r'<div class="row[^"]*" data-q="3"', html)) == 2  # offered on page 2 and page 3, one answer shared


def test_comparison_answers_are_shown_as_hints():
    html = build_review_html("t", {2: JPEG}, [q(5, 2, compare={"PW": "D"})], missing=[], compare_labels=["PW"])
    assert "PW: D" in html


def test_load_reads_key_sidecar_and_comparisons(tmp_path: Path):
    key = tmp_path / "key.csv"
    key.write_text("question_number,answer,note\n1,A,\n3,,no box\n", encoding="utf-8")
    sidecar = tmp_path / "key.csv.questions.json"
    sidecar.write_text(json.dumps({"meta": {}, "questions": {"1": {"stem": "S1", "options": {}, "page": 2, "status": "confident"}, "3": {"stem": "S3", "options": {}, "page": 3, "status": "blank"}}}), encoding="utf-8")
    other = tmp_path / "pw.csv"
    other.write_text("question_number,answer,note\n1,B,\n3,C,\n", encoding="utf-8")
    questions, missing = load_review_questions(key, sidecar, {"PW": other}, total=4)
    assert [x.number for x in questions] == [1, 3]
    assert questions[0].compare == {"PW": "B"} and questions[0].status == "confident" and questions[0].page == 2
    assert missing == [2, 4]
