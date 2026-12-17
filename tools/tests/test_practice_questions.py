import json

import pytest
from typer.testing import CliRunner

from affairz_tools import cli
from affairz_tools.ai.base import AiOutputError, check_practice_questions

GOOD = {"format": "MULTIPLE_STATEMENTS", "questionEn": "Consider the following statements:\n1. A\n2. B\n3. C\nWhich of the statements given above is/are correct?",
        "options": [{"label": "A", "textEn": "1 only"}, {"label": "B", "textEn": "2 only"}, {"label": "C", "textEn": "Both"}, {"label": "D", "textEn": "Neither"}], "correctLabel": "C", "explanationEn": "Statements 1 and 2 are accurate; statement 3 is not."}


def test_good_questions_pass_and_bad_ones_are_refused_not_repaired():
    assert check_practice_questions([GOOD])[0]["correctLabel"] == "C"
    for bad in ({**GOOD, "correctLabel": "Z"}, {**GOOD, "format": "DESCRIPTIVE"}, {**GOOD, "questionEn": "Which one?"}, {**GOOD, "options": [GOOD["options"][0]]},
                {**GOOD, "options": [{"label": "A", "textEn": "x"}, {"label": "A", "textEn": "y"}], "correctLabel": "A"}, {**GOOD, "extra": 1}, {**GOOD, "questionEn": "Consider the following statements:\n1. A\n2. B\nWhich of the statements is correct?"},
                {**GOOD, "explanationEn": "According to the provided text, both."}, {**GOOD, "options": [{"label": "1", "textEn": "x"}, {"label": "2", "textEn": "y"}], "correctLabel": "1"}, {**GOOD, "explanationEn": " "}):
        with pytest.raises(AiOutputError):
            check_practice_questions([bad])
    with pytest.raises(AiOutputError):
        check_practice_questions({"not": "a list"})


def test_a_requested_style_is_enforced():
    with pytest.raises(AiOutputError):
        check_practice_questions([GOOD], ("SINGLE_CORRECT",))


def test_questions_command_adds_drafts_and_uses_only_the_rewrite(tmp_path, monkeypatch):
    seen = []

    class Fake:
        def write_practice_questions(self, article, formats):
            seen.append((sorted(article), formats))
            return [GOOD]

    monkeypatch.setattr(cli, "get_provider", lambda settings: Fake())
    item = {"headlineEn": "H", "summaryEn": "S", "contentEn": "C", "contentKind": "EXPLAINER", "originalUrl": "https://example.com/m", "publishedAt": "2026-01-31T00:00:00Z", "retrievedAt": "2026-02-01T00:00:00Z", "aiDrafted": True, "likelyFormats": ["MULTIPLE_STATEMENTS", "SINGLE_CORRECT", "CHRONOLOGY"]}
    src, out = tmp_path / "a.json", tmp_path / "q.json"
    src.write_text(json.dumps({"formatVersion": 1, "kind": "ARTICLE", "source": {"name": "Mag"}, "items": [item]}))
    result = CliRunner().invoke(cli.app, ["magazine", "questions", str(src), "-o", str(out)])
    assert result.exit_code == 0, result.output
    doc = json.loads(out.read_text())
    assert doc["items"][0]["practiceQuestions"][0]["correctLabel"] == "C"
    assert seen[0][1] == ["MULTIPLE_STATEMENTS", "SINGLE_CORRECT"]  # capped at --per-item, in the item's likely order
    assert "sourceText" not in seen[0][0]


def test_a_draft_that_breaks_a_rule_is_asked_for_again(monkeypatch):
    from affairz_tools.ai.gemini import GeminiProvider

    replies = [[{**GOOD, "correctLabel": "Z"}], [GOOD]]
    provider = GeminiProvider.__new__(GeminiProvider)
    provider._generate_json = lambda system, contents, schema: replies.pop(0)
    assert provider.write_practice_questions({"headlineEn": "H", "summaryEn": "S", "contentEn": "C"}, ["MULTIPLE_STATEMENTS"])[0]["correctLabel"] == "C"
    replies[:] = [[{**GOOD, "correctLabel": "Z"}]] * 3
    with pytest.raises(AiOutputError):
        provider.write_practice_questions({"headlineEn": "H", "summaryEn": "S", "contentEn": "C"}, ["MULTIPLE_STATEMENTS"])
