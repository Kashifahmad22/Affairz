from affairz_tools.evaluation.linking import run_linking


def _export():
    return {
        "articles": [{"id": "A1", "text": "Synthetic zorblax migration corridor", "publishedAt": "2024-01-01T00:00:00Z", "subjectIds": []}],
        "questions": [
            {"id": "Q1", "textEn": "Synthetic question about cooking", "textHi": ""},
            {"id": "Q2", "textEn": "Synthetic zorblax migration corridor question", "textHi": ""},
            {"id": "Q3", "textEn": "Synthetic question about sailing", "textHi": ""},
        ],
        "judgments": [{"currentAffairId": "A1", "pyqQuestionId": "Q2", "label": "HIGH"}],
    }


def test_linking_finds_shared_vocabulary():
    result = run_linking(_export())
    assert result.kind == "LINKING"
    assert result.metrics["mrr"] == 1.0
    assert result.metrics["recall@5"] == 1.0
    assert result.metrics["ndcg@10"] == 1.0
    assert result.metrics["articles_evaluated"] == 1
    assert result.misses == []


def test_linking_records_miss_beyond_top_10_and_ignores_not_related():
    export = _export()
    export["questions"] += [{"id": f"F{i:02d}", "textEn": "Synthetic zorblax migration corridor zorblax", "textHi": ""} for i in range(12)]
    export["judgments"] = [
        {"currentAffairId": "A1", "pyqQuestionId": "Q1", "label": "LOW"},
        {"currentAffairId": "A1", "pyqQuestionId": "Q3", "label": "NOT_RELATED"},
    ]
    result = run_linking(export)
    assert [m["pyqQuestionId"] for m in result.misses] == ["Q1"]
    assert result.misses[0]["rank"] > 10
    assert result.metrics["recall@10"] == 0.0


def test_linking_without_judgments_reports_zero_articles():
    export = _export()
    export["judgments"] = []
    assert run_linking(export).metrics["articles_evaluated"] == 0


def test_linking_without_judgments_omits_metric_keys():
    export = _export()
    export["judgments"] = []
    assert run_linking(export).metrics == {"articles_evaluated": 0}


def test_linking_misses_capped_with_truncation_recorded():
    export = _export()
    export["questions"] = [{"id": f"Q{i:04d}", "textEn": "Synthetic filler", "textHi": ""} for i in range(2100)]
    export["judgments"] = [{"currentAffairId": "A1", "pyqQuestionId": f"Q{i:04d}", "label": "LOW"} for i in range(2100)]
    result = run_linking(export)
    body = result.to_body()
    assert len(result.misses) == 2090
    assert len(body["misses"]) <= 2000
    assert body["datasetSummary"]["missesTotal"] == 2090 and body["datasetSummary"]["missesTruncated"] is True
    ranks = [m["rank"] for m in body["misses"]]
    assert ranks == sorted(ranks, reverse=True)
