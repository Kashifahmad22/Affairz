import json

import httpx
from typer.testing import CliRunner

from affairz_tools import cli
from affairz_tools.api_client import AffairzClient

runner = CliRunner()
PAPER = {"year": 2024, "stage": "PRELIMS", "paperCode": "GS1", "heldOn": "2024-01-01", "answerKeyKind": "NONE"}
GOOD = {
    "formatVersion": 1,
    "kind": "PYQ",
    "paper": PAPER,
    "items": [{"questionNumber": 1, "format": "SINGLE_CORRECT", "extractionMethod": "MANUAL", "questionEn": "Synthetic q", "options": [{"label": "A"}, {"label": "B"}]}],
}


def _patch_transport(monkeypatch, handler):
    calls = []

    def wrapped(request):
        calls.append(request)
        return handler(request)

    original = AffairzClient.__init__
    monkeypatch.setenv("AFFAIRZ_ADMIN_TOKEN", "super-secret-token")
    monkeypatch.setattr(cli, "AffairzClient", lambda settings: original.__get__(obj := object.__new__(AffairzClient))(settings, transport=httpx.MockTransport(wrapped)) or obj)
    return calls


def _write(tmp_path, doc, name="doc.json"):
    p = tmp_path / name
    p.write_text(json.dumps(doc), encoding="utf-8")
    return p


def test_import_success_output(tmp_path, monkeypatch):
    calls = _patch_transport(monkeypatch, lambda r: httpx.Response(201, json={"success": True, "data": {"batch": {"id": "b1"}, "flaggedDuplicates": 2}}))
    result = runner.invoke(cli.app, ["import", str(_write(tmp_path, GOOD))])
    assert result.exit_code == 0, result.output
    assert "Batch: b1" in result.output and "Items: 1" in result.output and "Duplicates: 2" in result.output
    assert len(calls) == 1 and calls[0].headers["authorization"] == "Bearer super-secret-token"


def test_import_validation_failure_makes_no_http_call(tmp_path, monkeypatch):
    calls = _patch_transport(monkeypatch, lambda r: httpx.Response(500))
    bad = json.loads(json.dumps(GOOD))
    bad["items"][0]["answerLabel"] = "Z"
    result = runner.invoke(cli.app, ["import", str(_write(tmp_path, bad))])
    assert result.exit_code == 1 and "items.0.answerLabel" in result.output
    assert calls == []


def test_import_invalid_json_file(tmp_path):
    p = tmp_path / "bad.json"
    p.write_text("{nope", encoding="utf-8")
    result = runner.invoke(cli.app, ["import", str(p)])
    assert result.exit_code == 1 and "Cannot read" in result.output and "Traceback" not in result.output


def test_import_unreachable_api_is_clean(tmp_path, monkeypatch):
    def boom(request):
        raise httpx.ConnectError("refused", request=request)

    _patch_transport(monkeypatch, boom)
    result = runner.invoke(cli.app, ["import", str(_write(tmp_path, GOOD))])
    assert result.exit_code == 1 and "Cannot reach the API" in result.output
    assert "super-secret-token" not in result.output and "Traceback" not in result.output


def test_import_api_error_message(tmp_path, monkeypatch):
    _patch_transport(monkeypatch, lambda r: httpx.Response(400, json={"success": False, "error": {"message": "bad item 3"}}))
    result = runner.invoke(cli.app, ["import", str(_write(tmp_path, GOOD))])
    assert result.exit_code == 1 and "bad item 3" in result.output


def test_import_oversize_blocked_before_upload(tmp_path, monkeypatch):
    calls = _patch_transport(monkeypatch, lambda r: httpx.Response(201))
    monkeypatch.setattr(cli, "MAX_UPLOAD_BYTES", 10)
    result = runner.invoke(cli.app, ["import", str(_write(tmp_path, GOOD))])
    assert result.exit_code == 1 and "at most 10 bytes" in result.output and calls == []


HEADER = "question_number,page_number,format,question_en,question_hi,option_a_en,option_a_hi,option_b_en,option_b_hi,option_c_en,option_c_hi,option_d_en,option_d_hi,answer,marks,word_limit\n"


def _csv(tmp_path, body):
    p = tmp_path / "q.csv"
    p.write_text(HEADER + body, encoding="utf-8")
    return p


def _args(csv_path, out, *extra):
    return ["pyq", "from-csv", str(csv_path), "--year", "2024", "--stage", "PRELIMS", "--paper-code", "GS1", "--held-on", "2024-01-01", "-o", str(out), *extra]


def test_from_csv_writes_valid_document(tmp_path):
    out = tmp_path / "o.json"
    result = runner.invoke(cli.app, _args(_csv(tmp_path, "1,,SINGLE_CORRECT,Synthetic q,,A1,,B1,,,,,,B,,\n"), out, "--answer-key-kind", "PROVISIONAL"))
    assert result.exit_code == 0, result.output
    doc = json.loads(out.read_text(encoding="utf-8"))
    assert doc["paper"]["answerKeyKind"] == "PROVISIONAL" and doc["items"][0]["answerLabel"] == "B"


def test_from_csv_answers_without_kind_fails_and_writes_nothing(tmp_path):
    out = tmp_path / "o.json"
    result = runner.invoke(cli.app, _args(_csv(tmp_path, "1,,SINGLE_CORRECT,Synthetic q,,A1,,B1,,,,,,B,,\n"), out))
    assert result.exit_code == 1 and "answer-key-kind" in result.output and not out.exists()


def test_from_csv_no_answers_defaults_none(tmp_path):
    out = tmp_path / "o.json"
    result = runner.invoke(cli.app, _args(_csv(tmp_path, "1,,SINGLE_CORRECT,Synthetic q,,A1,,B1,,,,,,,,\n"), out))
    assert result.exit_code == 0 and json.loads(out.read_text())["paper"]["answerKeyKind"] == "NONE"


def test_from_csv_row_error_writes_nothing(tmp_path):
    out = tmp_path / "o.json"
    result = runner.invoke(cli.app, _args(_csv(tmp_path, "x,,SINGLE_CORRECT,Q,,,,,,,,,,,,\n"), out))
    assert result.exit_code == 1 and "row 2 (question_number)" in result.output and not out.exists()


def _export_payload():
    from datetime import datetime, timedelta, timezone

    held = datetime(2024, 6, 1, tzinfo=timezone.utc)
    articles = [{"id": f"A{i:02d}", "publishedAt": (held - timedelta(days=5 + i)).isoformat(), "text": "Synthetic editorial", "subjectIds": ["S1"]} for i in range(20)]
    questions = [
        {"id": "H1", "stage": "PRELIMS", "year": 2023, "heldOn": "2023-06-01T00:00:00Z", "subjectId": "S1", "textEn": "Synthetic history", "textHi": ""},
        {"id": "T1", "stage": "PRELIMS", "year": 2024, "heldOn": held.isoformat(), "subjectId": "S1", "textEn": "Synthetic target", "textHi": ""},
    ]
    return {"success": True, "data": {"articles": articles, "questions": questions, "judgments": [{"currentAffairId": "A00", "pyqQuestionId": "T1", "label": "HIGH"}]}}


def test_eval_backtest_posts_one_run_with_year_rows(monkeypatch):
    def handler(request):
        if request.method == "GET":
            return httpx.Response(200, json=_export_payload())
        return httpx.Response(201, json={"success": True, "data": {"id": "run-1"}})

    calls = _patch_transport(monkeypatch, handler)
    result = runner.invoke(cli.app, ["eval", "backtest", "--stage", "prelims", "--year", "2024", "--year", "2030", "--method", "frequency"])
    assert result.exit_code == 0 and "Run: run-1" in result.output
    posts = [c for c in calls if c.method == "POST"]
    assert len(posts) == 1
    body = json.loads(posts[0].content)
    assert body["kind"] == "BACKTEST"
    rows = {r["year"]: r for r in body["metrics"]["years"]}
    assert rows[2024]["status"] == "ok" and rows[2030]["status"] == "untestable"
    assert "super-secret-token" not in result.output


def test_eval_linking_dry_run_does_not_post(monkeypatch):
    calls = _patch_transport(monkeypatch, lambda r: httpx.Response(200, json=_export_payload()))
    result = runner.invoke(cli.app, ["eval", "linking", "--dry-run"])
    assert result.exit_code == 0
    assert json.loads(result.output)["kind"] == "LINKING"
    assert all(c.method == "GET" for c in calls)


def test_eval_backtest_rejects_bad_method():
    result = runner.invoke(cli.app, ["eval", "backtest", "--stage", "PRELIMS", "--year", "2024", "--method", "nope"])
    assert result.exit_code == 1


def test_eval_reports_api_error(monkeypatch):
    _patch_transport(monkeypatch, lambda r: httpx.Response(401, json={"success": False, "error": {"message": "Unauthorized"}}))
    result = runner.invoke(cli.app, ["eval", "linking"])
    assert result.exit_code == 1 and "Unauthorized" in result.output


def test_eval_linking_without_judgments_fails_and_posts_nothing(monkeypatch):
    payload = _export_payload()
    payload["data"]["judgments"] = []
    calls = _patch_transport(monkeypatch, lambda r: httpx.Response(200, json=payload))
    result = runner.invoke(cli.app, ["eval", "linking"])
    assert result.exit_code == 1 and "no judgments yet" in result.output.lower()
    assert all(c.method == "GET" for c in calls)


def test_eval_backtest_with_undated_target_question_runs_cleanly(monkeypatch):
    payload = _export_payload()
    payload["data"]["questions"][1]["heldOn"] = None
    calls = _patch_transport(monkeypatch, lambda r: httpx.Response(200, json=payload) if r.method == "GET" else httpx.Response(201, json={"success": True, "data": {"id": "run-2"}}))
    result = runner.invoke(cli.app, ["eval", "backtest", "--stage", "PRELIMS", "--year", "2024", "--method", "bm25"])
    assert result.exit_code == 0 and "Traceback" not in result.output
    row = json.loads([c for c in calls if c.method == "POST"][0].content)["metrics"]["years"][0]
    assert row["status"] == "untestable" and "no exam date recorded" in row["reason"]


def test_eval_unexpected_export_shape_fails_cleanly(monkeypatch):
    payload = _export_payload()
    payload["data"]["articles"][0]["publishedAt"] = None
    _patch_transport(monkeypatch, lambda r: httpx.Response(200, json=payload))
    result = runner.invoke(cli.app, ["eval", "backtest", "--stage", "PRELIMS", "--year", "2024", "--method", "bm25", "--dry-run"])
    assert result.exit_code == 1 and "Traceback" not in result.output and "Evaluation failed" in result.output
    assert not isinstance(result.exception, AttributeError)


def test_from_csv_uppercases_stage_and_mains_defaults_to_descriptive(tmp_path):
    out = tmp_path / "o.json"
    args = ["pyq", "from-csv", str(_csv(tmp_path, "1,,,Synthetic mains q,,,,,,,,,,,15,250\n")), "--year", "2024", "--stage", "mains", "--paper-code", "GS-M1", "--held-on", "2024-01-01", "-o", str(out)]
    result = runner.invoke(cli.app, args)
    assert result.exit_code == 0, result.output
    doc = json.loads(out.read_text(encoding="utf-8"))
    assert doc["paper"]["stage"] == "MAINS" and doc["items"][0]["format"] == "DESCRIPTIVE"


def test_from_csv_mains_with_options_or_answer_fails_with_row_errors(tmp_path):
    out = tmp_path / "o.json"
    body = "1,,,Synthetic q,,A1,,B1,,,,,,B,,\n2,,SINGLE_CORRECT,Synthetic q2,,,,,,,,,,,,\n"
    args = ["pyq", "from-csv", str(_csv(tmp_path, body)), "--year", "2024", "--stage", "MAINS", "--paper-code", "GS-M1", "--held-on", "2024-01-01", "-o", str(out), "--answer-key-kind", "FINAL"]
    result = runner.invoke(cli.app, args)
    assert result.exit_code == 1 and not out.exists()
    assert "row 2" in result.output and "option" in result.output and "answer" in result.output and "row 3 (format)" in result.output
