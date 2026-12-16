from datetime import datetime, timedelta, timezone

from affairz_tools.evaluation.backtest import combine, run_backtest

HELD = datetime(2024, 6, 1, tzinfo=timezone.utc)


def _q(qid, year, subject, text="Synthetic question", held="2024-06-01T00:00:00Z"):
    return {"id": qid, "stage": "PRELIMS", "year": year, "heldOn": held, "subjectId": subject, "textEn": text, "textHi": ""}


def _articles(n, text="Synthetic editorial", subjects=("S1",)):
    return [{"id": f"A{i:02d}", "publishedAt": (HELD - timedelta(days=10 + i)).isoformat(), "text": text, "subjectIds": list(subjects)} for i in range(n)]


def _export(articles, judgments=(), questions=None):
    base = [_q("H1", 2022, "S1", "Synthetic zorblax"), _q("H2", 2023, "S1", "Synthetic zorblax"), _q("T1", 2024, "S2", "Synthetic target")]
    return {"articles": articles, "questions": questions or base, "judgments": list(judgments)}


def test_backtest_untestable_below_minimum():
    result = run_backtest(_export(_articles(19)), 2024, "PRELIMS", "bm25")
    assert result.row["status"] == "untestable"
    assert result.row["reason"] == "only 19 editorials before the exam"
    assert "precision@5" not in result.row


def test_backtest_testable_at_minimum():
    result = run_backtest(_export(_articles(20)), 2024, "PRELIMS", "bm25")
    assert result.row["status"] == "ok" and result.row["candidates"] == 20


def test_backtest_excludes_exam_day_and_window_edges():
    arts = _articles(19)
    arts.append({"id": "EXAMDAY", "publishedAt": HELD.isoformat(), "text": "x", "subjectIds": []})
    arts.append({"id": "TOOOLD", "publishedAt": (HELD - timedelta(days=366)).isoformat(), "text": "x", "subjectIds": []})
    assert run_backtest(_export(arts), 2024, "PRELIMS", "bm25").row["reason"] == "only 19 editorials before the exam"
    arts.append({"id": "EDGE", "publishedAt": (HELD - timedelta(days=365)).isoformat(), "text": "x", "subjectIds": []})
    assert run_backtest(_export(arts), 2024, "PRELIMS", "bm25").row["status"] == "ok"


def test_backtest_window_uses_earliest_held_on():
    qs = [_q("H1", 2023, "S1"), _q("T1", 2024, "S2", held="2024-06-01T00:00:00Z"), _q("T2", 2024, "S2", held="2024-06-05T00:00:00Z")]
    arts = _articles(19) + [{"id": "LATE", "publishedAt": "2024-06-03T00:00:00Z", "text": "x", "subjectIds": []}]
    assert run_backtest(_export(arts, questions=qs), 2024, "PRELIMS", "bm25").row["status"] == "untestable"


def test_backtest_frequency_counts_distinct_years_and_metrics():
    arts = _articles(20)
    arts[0]["subjectIds"] = ["S1"]
    for a in arts[1:]:
        a["subjectIds"] = ["S9"]
    qs = [_q("H1", 2022, "S1"), _q("H1b", 2022, "S1"), _q("H2", 2023, "S1"), _q("T1", 2024, "S1")]
    judgments = [{"currentAffairId": "A00", "pyqQuestionId": "T1", "label": "HIGH"}, {"currentAffairId": "A01", "pyqQuestionId": "T1", "label": "NOT_RELATED"}]
    result = run_backtest(_export(arts, judgments, qs), 2024, "PRELIMS", "frequency")
    row = result.row
    assert row["status"] == "ok" and row["positives"] == 1
    assert row["precision@5"] == 0.2 and row["precision@10"] == 0.1
    assert row["coverage@10"] == 1.0 and row["auc"] == 1.0  # A00 scores 2 distinct years, others 0


def test_backtest_bm25_ranks_overlapping_article_first_and_reports_missing_year():
    arts = _articles(20)
    arts[7]["text"] = "Synthetic zorblax zorblax"
    judgments = [{"currentAffairId": "A07", "pyqQuestionId": "T1", "label": "MEDIUM"}]
    result = run_backtest(_export(arts, judgments), 2024, "PRELIMS", "bm25")
    assert result.row["auc"] == 1.0 and result.row["precision@5"] == 0.2
    missing = run_backtest(_export(arts), 2030, "PRELIMS", "bm25")
    assert missing.row["status"] == "untestable" and "reason" in missing.row


def test_combine_serialises_years():
    export = _export(_articles(20))
    r = run_backtest(export, 2024, "PRELIMS", "bm25")
    body = combine([r], "PRELIMS", "bm25", export).to_body()
    assert body["kind"] == "BACKTEST" and body["metrics"]["years"][0]["year"] == 2024


def _rank_export(n_pos_ranks):
    arts = _articles(30)
    for i, a in enumerate(arts):
        a["text"] = "Synthetic zorblax " * (30 - i)  # strictly decreasing scores: A00 rank 1 ...
        a["publishedAt"] = (HELD - timedelta(days=10)).isoformat()
    judgments = [{"currentAffairId": f"A{r - 1:02d}", "pyqQuestionId": "T1", "label": "HIGH"} for r in n_pos_ranks]
    return _export(arts, judgments)


def test_bm25_precision_and_miss_threshold_pinned():
    result = run_backtest(_rank_export([6, 11]), 2024, "PRELIMS", "bm25")
    row = result.row
    assert row["positives"] == 2
    assert row["precision@5"] == 0.0 and row["precision@10"] == 0.1
    assert [m["rank"] for m in result.misses] == [11]
    assert "relatedOutsideWindow" in row


def test_backtest_misses_capped():
    n = 2100
    arts = [{"id": f"A{i:04d}", "publishedAt": (HELD - timedelta(days=10)).isoformat(), "text": "x", "subjectIds": ["S9"]} for i in range(n)]
    judgments = [{"currentAffairId": a["id"], "pyqQuestionId": "T1", "label": "LOW"} for a in arts]
    export = _export(arts, judgments)
    body = combine([run_backtest(export, 2024, "PRELIMS", "frequency")], "PRELIMS", "frequency", export).to_body()
    assert len(body["misses"]) == 2000
    assert body["datasetSummary"]["missesTotal"] == n - 10 and body["datasetSummary"]["missesTruncated"] is True


def test_coverage_ignores_out_of_window_articles_but_reports_them():
    arts = _articles(20, subjects=("S9",))
    arts.append({"id": "OLD", "publishedAt": (HELD - timedelta(days=400)).isoformat(), "text": "x", "subjectIds": []})
    qs = [_q("H1", 2023, "S1"), _q("T1", 2024, "S1"), _q("T2", 2024, "S1")]
    judgments = [
        {"currentAffairId": "A00", "pyqQuestionId": "T1", "label": "HIGH"},
        {"currentAffairId": "OLD", "pyqQuestionId": "T2", "label": "HIGH"},
    ]
    row = run_backtest(_export(arts, judgments, qs), 2024, "PRELIMS", "frequency").row
    assert row["coverage@10"] == 1.0
    assert row["relatedOutsideWindow"] == 1


def test_ties_do_not_depend_on_id_order():
    def build(newest_id):
        arts = _articles(20, subjects=("S9",))
        for i, a in enumerate(arts):
            a["publishedAt"] = (HELD - timedelta(days=10 + i)).isoformat()
        newest = arts[0]
        newest["id"] = newest_id
        j = [{"currentAffairId": newest_id, "pyqQuestionId": "T1", "label": "HIGH"}]
        return run_backtest(_export(arts, j), 2024, "PRELIMS", "frequency").row

    # all scores tie (0); the newest article wins whatever its id sorts like
    assert build("A00")["precision@5"] == build("ZZZ")["precision@5"] == 0.2


def test_frequency_degenerate_subjects_flagged():
    arts = _articles(20, subjects=("S9",))
    arts[0]["subjectIds"] = ["S1"]
    row = run_backtest(_export(arts), 2024, "PRELIMS", "frequency").row
    assert row["candidatesWithSubject"] == 1 and "note" in row
    ok = run_backtest(_export(_articles(20)), 2024, "PRELIMS", "frequency").row
    assert ok["candidatesWithSubject"] == 20 and "note" not in ok


def test_backtest_null_held_on_in_target_year_is_untestable_without_scores():
    qs = [_q("H1", 2023, "S1"), _q("T1", 2024, "S2", held=None), _q("T2", 2024, "S2", held=None)]
    row = run_backtest(_export(_articles(30), questions=qs), 2024, "PRELIMS", "bm25").row
    assert row["status"] == "untestable"
    assert row["reason"] == "no exam date recorded for 2 question(s)"
    assert "precision@5" not in row and "auc" not in row


def test_backtest_drops_null_held_on_questions_and_counts_them():
    qs = [_q("H1", 2023, "S1"), _q("T1", 2024, "S2"), _q("T2", 2024, "S2", held=None)]
    result = run_backtest(_export(_articles(20), questions=qs), 2024, "PRELIMS", "bm25")
    assert result.row["status"] == "ok"
    assert result.row["questionsWithoutDate"] == 1
    clean = run_backtest(_export(_articles(20)), 2024, "PRELIMS", "bm25")
    assert "questionsWithoutDate" not in clean.row
