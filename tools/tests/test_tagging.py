import json

import pytest
from typer.testing import CliRunner

from affairz_tools import cli
from affairz_tools.ai.base import AiOutputError, check_question_tag
from affairz_tools.pyq.tagging import build_profile, render_profile_markdown, tag_document

runner = CliRunner()
GOOD = {"subject": "History", "currentAffairsLevel": 0, "caType": "NONE", "reason": "A settled historical fact, not tied to a recent event.", "confidence": 0.9}
NEWS = {"subject": "Indian Economy", "currentAffairsLevel": 2, "caType": "SCHEME_OR_POLICY", "reason": "Asks about a scheme launched shortly before the exam.", "confidence": 0.8}


def doc(items, year=2090):
    return {"formatVersion": 1, "kind": "PYQ", "paper": {"year": year, "stage": "PRELIMS", "paperCode": "SYN", "heldOn": f"{year}-10-01", "answerKeyKind": "NONE"}, "items": items}


def item(n, text, fmt="SINGLE_CORRECT"):
    return {"questionNumber": n, "questionEn": text, "format": fmt, "extractionMethod": "MANUAL", "options": [{"label": "A", "textEn": "Synthetic A"}, {"label": "B", "textEn": "Synthetic B"}]}


class FakeProvider:
    name = "fake"

    def __init__(self, answers):
        self.answers, self.calls = answers, []

    def classify_question(self, question, held_on, subjects):
        self.calls.append(question["questionNumber"])
        return self.answers[question["questionNumber"]]


def test_check_accepts_a_valid_tag():
    assert check_question_tag(GOOD)["subject"] == "History"


@pytest.mark.parametrize("change", [
    {"subject": "Astrology"}, {"currentAffairsLevel": 3}, {"currentAffairsLevel": 0, "caType": "SPORTS"}, {"currentAffairsLevel": 2, "caType": "NONE"},
    {"caType": "MADE_UP", "currentAffairsLevel": 1}, {"reason": ""}, {"confidence": 1.5}, {"extra": "field"},
])
def test_check_rejects_invalid_tags(change):
    with pytest.raises(AiOutputError):
        check_question_tag({**GOOD, **change})


def test_tag_document_tags_every_question_and_marks_it_ai_draft():
    d = doc([item(1, "Synthetic history question"), item(2, "Synthetic scheme question")])
    result = tag_document(d, FakeProvider({1: GOOD, 2: NEWS}))
    assert [t["questionNumber"] for t in result["tags"]] == [1, 2]
    assert result["tags"][1]["currentAffairsLevel"] == 2 and result["tags"][1]["format"] == "SINGLE_CORRECT"
    assert result["meta"]["tagMethod"] == "AI-draft" and result["meta"]["reviewed"] is False
    assert result["meta"]["year"] == 2090 and result["meta"]["heldOn"] == "2090-10-01"


def test_a_bad_model_answer_is_recorded_not_repaired():
    result = tag_document(doc([item(1, "Q one"), item(2, "Q two")]), FakeProvider({1: {**GOOD, "subject": "Astrology"}, 2: NEWS}))
    assert result["tags"][0].get("subject") is None and "error" in result["tags"][0]
    assert result["tags"][1]["subject"] == "Indian Economy"


def test_cached_questions_are_not_sent_again():
    d = doc([item(1, "Synthetic history question"), item(2, "Synthetic scheme question")])
    first = FakeProvider({1: GOOD, 2: NEWS})
    cache = {}
    tag_document(d, first, cache=cache)
    second = FakeProvider({1: GOOD, 2: NEWS})
    tag_document(d, second, cache=cache)
    assert first.calls == [1, 2] and second.calls == []


def test_profile_counts_levels_types_formats_and_years():
    a = tag_document(doc([item(1, "q1"), item(2, "q2", "MULTIPLE_STATEMENTS")], 2090), FakeProvider({1: GOOD, 2: NEWS}))
    b = tag_document(doc([item(1, "q3", "MATCH_FOLLOWING")], 2091), FakeProvider({1: {**NEWS, "subject": "Geography", "caType": "PLACE_OR_PERSON_IN_NEWS"}}))
    profile = build_profile([a, b])
    assert profile["total"] == 3 and profile["currentAffairsTotal"] == 2
    assert profile["byYear"]["2090"]["currentAffairs"] == 1 and profile["byYear"]["2091"]["currentAffairs"] == 1
    assert profile["caByType"] == {"SCHEME_OR_POLICY": 1, "PLACE_OR_PERSON_IN_NEWS": 1}
    assert profile["caByFormat"] == {"MULTIPLE_STATEMENTS": 1, "MATCH_FOLLOWING": 1}
    assert profile["caBySubject"] == {"Indian Economy": 1, "Geography": 1}
    markdown = render_profile_markdown(profile)
    assert "Synthetic" not in markdown and "SCHEME_OR_POLICY" in markdown and "AI-draft" in markdown


def test_cli_tag_and_profile_round_trip(tmp_path, monkeypatch):
    src = tmp_path / "imp.json"
    src.write_text(json.dumps(doc([item(1, "q one"), item(2, "q two")])), encoding="utf-8")
    monkeypatch.setattr(cli, "_require_provider", lambda: FakeProvider({1: GOOD, 2: NEWS}))
    out = tmp_path / "tags.json"
    result = runner.invoke(cli.app, ["pyq", "tag", str(src), "-o", str(out)])
    assert result.exit_code == 0, result.output
    assert len(json.loads(out.read_text())["tags"]) == 2
    report = tmp_path / "profile.md"
    result = runner.invoke(cli.app, ["pyq", "profile", str(out), "-o", str(report)])
    assert result.exit_code == 0, result.output
    assert "Current-affairs share" in report.read_text()
