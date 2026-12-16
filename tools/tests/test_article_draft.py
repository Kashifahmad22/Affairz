import json

import pytest
from typer.testing import CliRunner

from affairz_tools import cli
from affairz_tools.ai.base import AiOutputError
from affairz_tools.article.draft import PLACEHOLDER, build_article_item, html_to_text
from affairz_tools.pyq.build import build_document, extract_with_ai
from affairz_tools.schema import validate_document

runner = CliRunner()
KW = dict(source_name="Synthetic Source", original_url="https://example.org/a", published_at="2026-01-05T06:00:00Z",
          retrieved_at="2026-01-06T00:00:00Z", content_kind="EDITORIAL", subjects=["Polity"])


class FakeProvider:
    name = "fake"

    def __init__(self, draft=None, questions=None):
        self.draft, self.questions, self.seen = draft, questions or {}, []

    def draft_article(self, text, source_name, subjects):
        self.seen.append((text, source_name, subjects))
        return self.draft

    def extract_questions(self, page_image_png, stage):
        return self.questions[page_image_png]


GOOD = {"headlineEn": "Synthetic headline", "summaryEn": "Synthetic summary", "contentEn": "Synthetic body", "suggestedSubjects": ["Polity"]}


def test_draft_with_provider_marks_ai_and_keeps_source_private_text():
    provider = FakeProvider(GOOD)
    item = build_article_item("Synthetic original text.", provider=provider, **KW)
    assert item["aiDrafted"] is True
    assert item["sourceText"] == "Synthetic original text."
    assert item["originalUrl"] == "https://example.org/a" and item["publishedAt"] == "2026-01-05T06:00:00Z"
    assert item["headlineEn"] == "Synthetic headline"
    assert provider.seen == [("Synthetic original text.", "Synthetic Source", ["Polity"])]


def test_provider_cannot_override_provenance():
    sneaky = FakeProvider({**GOOD, "originalUrl": "https://evil.example", "aiDrafted": False})
    with pytest.raises(AiOutputError):
        build_article_item("text", provider=sneaky, **KW)


def test_draft_without_provider_uses_placeholders():
    item = build_article_item("First line here\nSecond line", provider=None, **KW)
    assert item["headlineEn"] == "First line here"
    assert item["summaryEn"] == item["contentEn"] == PLACEHOLDER
    assert item["aiDrafted"] is False and item["sourceText"] == "First line here\nSecond line"


def test_model_declining_to_draft_is_rejected_not_filled():
    with pytest.raises(AiOutputError):
        build_article_item("text", provider=FakeProvider({"headlineEn": "H", "summaryEn": "", "contentEn": ""}), **KW)


def test_html_is_stripped_to_text():
    assert html_to_text("<html><head><style>x{}</style></head><body><h1>Title</h1><p>A &amp; B</p><script>evil()</script></body></html>") == "Title\nA & B"


def test_ai_extracted_items_are_marked_ai():
    provider = FakeProvider(questions={
        b"p1": [{"questionNumber": 1, "format": "SINGLE_CORRECT", "questionEn": "Synthetic q1", "options": [{"label": "A", "textEn": "a"}, {"label": "B", "textEn": "b"}], "answerLabel": "B"}],
    })
    questions = extract_with_ai(provider, [(1, b"p1")], "PRELIMS")
    paper = {"year": 2024, "stage": "PRELIMS", "paperCode": "GS1", "heldOn": "2024-01-01", "answerKeyKind": "NONE"}
    import tempfile, pathlib

    with tempfile.TemporaryDirectory() as d:
        f = pathlib.Path(d) / "x.pdf"
        f.write_bytes(b"%PDF")
        doc = build_document(questions, paper, f, None)
    item = doc["items"][0]
    assert item["extractionMethod"] == "AI" and "extractionConfidence" not in item and item["pageNumber"] == 1
    assert validate_document(doc) == []


def test_ai_extraction_rejects_bad_output():
    dup = FakeProvider(questions={b"a": [{"questionNumber": 1, "format": "SINGLE_CORRECT", "questionEn": "q", "options": [{"label": "A"}, {"label": "B"}]}],
                                  b"b": [{"questionNumber": 1, "format": "SINGLE_CORRECT", "questionEn": "q", "options": [{"label": "A"}, {"label": "B"}]}]})
    with pytest.raises(AiOutputError, match="more than once"):
        extract_with_ai(dup, [(1, b"a"), (2, b"b")], "PRELIMS")
    few = FakeProvider(questions={b"a": [{"questionNumber": 1, "format": "SINGLE_CORRECT", "questionEn": "q", "options": [{"label": "A"}]}]})
    with pytest.raises(AiOutputError, match="fewer than 2"):
        extract_with_ai(few, [(1, b"a")], "PRELIMS")
    bad_key = FakeProvider(questions={b"a": [{"questionNumber": 1, "format": "SINGLE_CORRECT", "questionEn": "q", "answerLabel": "D", "options": [{"label": "A"}, {"label": "B"}]}]})
    with pytest.raises(AiOutputError, match="answerLabel"):
        extract_with_ai(bad_key, [(1, b"a")], "PRELIMS")


def test_mains_ai_items_are_descriptive_and_marked():
    provider = FakeProvider(questions={b"a": [{"questionNumber": 1, "format": "DESCRIPTIVE", "questionEn": "Synthetic essay?", "marks": 10, "wordLimit": 150}]})
    questions = extract_with_ai(provider, [(1, b"a")], "MAINS")
    assert questions[0].method == "AI" and questions[0].confidence is None


# CLI

def test_cli_extract_ai_with_provider_none_fails_clearly(tmp_path, monkeypatch):
    monkeypatch.delenv("AI_PROVIDER", raising=False)
    pdf = tmp_path / "p.pdf"
    pdf.write_bytes(b"%PDF-1.4")
    result = runner.invoke(cli.app, ["pyq", "extract", str(pdf), "--year", "2024", "--stage", "PRELIMS", "--paper-code", "GS1", "--held-on", "2024-01-01", "--extractor", "ai", "-o", str(tmp_path / "o.json")])
    assert result.exit_code == 1 and "AI_PROVIDER is none" in result.output and "Traceback" not in result.output


def test_cli_extract_ai_gemini_without_key(tmp_path, monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "gemini")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    pdf = tmp_path / "p.pdf"
    pdf.write_bytes(b"%PDF-1.4")
    result = runner.invoke(cli.app, ["pyq", "extract", str(pdf), "--year", "2024", "--stage", "PRELIMS", "--paper-code", "GS1", "--held-on", "2024-01-01", "--extractor", "ai", "-o", str(tmp_path / "o.json")])
    assert result.exit_code == 1 and "GEMINI_API_KEY is not set" in result.output


def test_cli_extract_ai_end_to_end_with_fake_provider(tmp_path, monkeypatch):
    provider = FakeProvider(questions={b"png1": [{"questionNumber": 1, "format": "SINGLE_CORRECT", "questionEn": "Synthetic q", "options": [{"label": "A"}, {"label": "B"}]}]})
    monkeypatch.setattr(cli, "get_provider", lambda settings: provider)
    monkeypatch.setattr(cli, "render_pages_png", lambda pdf: iter([(1, b"png1")]))
    pdf = tmp_path / "p.pdf"
    pdf.write_bytes(b"%PDF-1.4")
    out = tmp_path / "o.json"
    result = runner.invoke(cli.app, ["pyq", "extract", str(pdf), "--year", "2024", "--stage", "PRELIMS", "--paper-code", "GS1", "--held-on", "2024-01-01", "--extractor", "ai", "-o", str(out)])
    assert result.exit_code == 0, result.output
    doc = json.loads(out.read_text())
    assert doc["items"][0]["extractionMethod"] == "AI"
    assert validate_document(doc) == []


def test_cli_article_draft_ai_and_placeholder(tmp_path, monkeypatch):
    src = tmp_path / "a.html"
    src.write_text("<p>Synthetic editorial text</p>", encoding="utf-8")
    out = tmp_path / "o.json"
    args = ["article", "draft", str(src), "--source", "Synthetic Source", "--url", "https://example.org/a", "--published-at", "2026-01-05T06:00:00Z", "-o", str(out)]
    monkeypatch.delenv("AI_PROVIDER", raising=False)
    result = runner.invoke(cli.app, args)
    assert result.exit_code == 0, result.output
    doc = json.loads(out.read_text())
    assert doc["items"][0]["aiDrafted"] is False and doc["items"][0]["originalUrl"] == "https://example.org/a"
    monkeypatch.setattr(cli, "get_provider", lambda s: FakeProvider(GOOD))
    result = runner.invoke(cli.app, args)
    assert result.exit_code == 0, result.output
    item = json.loads(out.read_text())["items"][0]
    assert item["aiDrafted"] is True and item["sourceText"] == "Synthetic editorial text"


def test_cli_article_draft_invalid_model_output_is_clean_error(tmp_path, monkeypatch):
    src = tmp_path / "a.txt"
    src.write_text("Synthetic text", encoding="utf-8")
    monkeypatch.setattr(cli, "get_provider", lambda s: FakeProvider({"headlineEn": "H"}))
    out = tmp_path / "o.json"
    result = runner.invoke(cli.app, ["article", "draft", str(src), "--source", "S", "--url", "https://example.org/a", "--published-at", "2026-01-05T06:00:00Z", "-o", str(out)])
    assert result.exit_code == 1 and "Traceback" not in result.output and not out.exists()


def test_cli_article_draft_bad_date_and_url_count(tmp_path):
    src = tmp_path / "a.txt"
    src.write_text("t", encoding="utf-8")
    base = ["article", "draft", str(src), "--source", "S", "-o", str(tmp_path / "o.json")]
    assert runner.invoke(cli.app, base + ["--url", "https://e.org", "--published-at", "2026-01-05"]).exit_code == 1
    assert runner.invoke(cli.app, base + ["--url", "https://e.org", "--url", "https://f.org", "--published-at", "2026-01-05T00:00:00Z"]).exit_code == 1
