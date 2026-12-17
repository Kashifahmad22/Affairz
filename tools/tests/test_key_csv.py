import hashlib
import json

import pytest
from typer.testing import CliRunner

from affairz_tools import cli
from affairz_tools.pyq.key_csv import KeyCsvError, parse_key_csv
from affairz_tools.schema import validate_document


def _pdf(path, lines):
    from fpdf import FPDF

    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Helvetica", size=11)
    for line in lines:
        pdf.multi_cell(0, 7, line, new_x="LMARGIN", new_y="NEXT")
    pdf.output(str(path))
    return path


def _paper(tmp_path, count=5):
    lines = ["Synthetic Prelims Paper - fixture only, not a real exam"]
    for n in range(1, count + 1):
        lines.append(f"{n}. Synthetic question {n}?")
        lines += [f"({chr(97 + i)}) Synthetic option {chr(65 + i)}" for i in range(4)]
    return _pdf(tmp_path / "paper.pdf", lines)


def _csv(tmp_path, body, header="question_number,answer,note\n"):
    path = tmp_path / "key.csv"
    path.write_bytes((header + body).encode("utf-8"))
    return path


def _extract(tmp_path, *extra, kind="UNOFFICIAL", count=5):
    out = tmp_path / "out.json"
    args = ["pyq", "extract", str(_paper(tmp_path, count)), "--year", "2024", "--stage", "PRELIMS", "--paper-code", "GS1", "--held-on", "2024-01-01",
            "-o", str(out), *extra]
    if kind:
        args += ["--key-kind", kind]
    return CliRunner().invoke(cli.app, args), out


def test_parse_rules(tmp_path):
    key = parse_key_csv(_csv(tmp_path, "1,a,\n2,B/C,disputed\n3,,\n4,D,unverified: single source\n5, c ,\n"))
    assert key.answers == {1: "A", 4: "D", 5: "C"}
    joined = "\n".join(key.warnings)
    assert "Q2: answer not applied, key value 'B/C'" in joined and "disputed" in joined
    assert "Q3: answer not applied, key value ''" in joined
    assert "Q4: key note on answer D: unverified: single source" in joined
    assert not any(w.startswith(("Q1:", "Q5:")) for w in key.warnings)


@pytest.mark.parametrize("header,body,expect", [
    ("question_number,answer\n", "1,A\n", "missing column"),
    ("question_number,answer,note\n", "1,A,\n1,B,\n", "appears more than once"),
    ("question_number,answer,note\n", "x,A,\n", "not a positive whole number"),
    ("question_number,answer,note\n", "", "no rows"),
])
def test_parse_errors(tmp_path, header, body, expect):
    with pytest.raises(KeyCsvError) as error:
        parse_key_csv(_csv(tmp_path, body, header))
    assert expect in str(error.value)


def test_extract_with_csv_produces_valid_unofficial_document(tmp_path):
    key = _csv(tmp_path, "1,A,\n2,b,unverified: one source\n3,B/C,disputed\n4,D,\n5,C,\n")
    result, out = _extract(tmp_path, "--answer-key-csv", str(key), "--series", "a")
    assert result.exit_code == 0, result.output
    doc = json.loads(out.read_text(encoding="utf-8"))
    assert validate_document(doc) == []
    assert doc["paper"]["answerKeyKind"] == "UNOFFICIAL" and doc["paper"]["bookletSeries"] == "A"
    assert doc["paper"]["answerKeySha256"] == hashlib.sha256(key.read_bytes()).hexdigest()
    assert [i.get("answerLabel") for i in doc["items"]] == ["A", "B", None, "D", "C"]
    assert "key value 'B/C'" in result.output and "disputed" in result.output and "unverified: one source" in result.output


def test_csv_key_needs_key_kind_and_excludes_pdf_key(tmp_path):
    key = _csv(tmp_path, "1,A,\n")
    result, _ = _extract(tmp_path, "--answer-key-csv", str(key), kind=None)
    assert result.exit_code == 1 and "--key-kind" in result.output
    result, _ = _extract(tmp_path, "--answer-key-csv", str(key), "--answer-key", str(_pdf(tmp_path / "k.pdf", ["1 (a)"])))
    assert result.exit_code == 1 and "cannot be used together" in result.output


def test_csv_key_edge_cases_warn_or_fail(tmp_path):
    stray = _csv(tmp_path, "1,A,\n2,B,\n3,C,\n4,D,\n5,A,\n9,B,\n")
    result, out = _extract(tmp_path, "--answer-key-csv", str(stray))
    assert result.exit_code == 0 and "not extracted: [9]" in result.output
    dup = _csv(tmp_path, "1,A,\n1,B,\n")
    result, _ = _extract(tmp_path, "--answer-key-csv", str(dup))
    assert result.exit_code == 1 and "appears more than once" in result.output
    thin = _csv(tmp_path, "1,A,\n2,B,\n3,C,\n")  # 3 of 5 answered = 60%
    result, out = _extract(tmp_path, "--answer-key-csv", str(thin))
    assert result.exit_code == 1 and "under 80%" in result.output
    missing = _csv(tmp_path, "1,A,\n2,B,\n3,C,\n4,D,\n")  # Q5 has no row but 4 of 5 = 80%
    result, out = _extract(tmp_path, "--answer-key-csv", str(missing))
    assert result.exit_code == 0 and "Q5: no answer found in key" in result.output
    doc = json.loads(out.read_text(encoding="utf-8"))
    assert validate_document(doc) == []


def test_answers_are_never_taken_from_the_question_pdf(tmp_path):
    result, out = _extract(tmp_path, kind=None)
    assert result.exit_code == 0
    doc = json.loads(out.read_text(encoding="utf-8"))
    assert doc["paper"]["answerKeyKind"] == "NONE" and all("answerLabel" not in i for i in doc["items"])
