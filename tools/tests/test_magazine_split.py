from affairz_tools.magazine.split import split_magazine

FILLER = "This is body text about the topic with several sentences of detail. " * 8


def _doc():
    return f"""
 Table of Contents
1. POLITY ______ 3
   1.1. Delimitation ______ 3
2. ECONOMY ______ 9
------
1. POLITY AND GOVERNANCE
1.1. DELIMITATION
Why in the news?
{FILLER}
www.visionias.in
12
1.2. Sports Administration
{FILLER}
1.3. News in Shorts
  1.3.1. 50th Meeting of PRAGATI
{FILLER}
  1.3.2. Census 2027
{FILLER}
2. ECONOMY
2.1. State Finances
{FILLER}
3. This numbered sentence is not a heading
Some stray line 2.7. that is not a heading.
"""


def test_items_are_split_in_order_with_their_section():
    items = split_magazine(_doc())
    assert [i["number"] for i in items] == ["1.1", "1.2", "1.3.1", "1.3.2", "2.1"]
    assert items[0]["title"] == "DELIMITATION" and items[0]["section"] == "Polity And Governance"
    assert items[4]["section"] == "Economy"


def test_page_furniture_is_removed_and_parent_headings_are_dropped():
    items = split_magazine(_doc())
    assert all("visionias" not in i["text"] for i in items)
    assert "1.3" not in [i["number"] for i in items]


def test_out_of_sequence_numbers_are_not_treated_as_headings():
    assert "2.7" not in [i["number"] for i in split_magazine(_doc())]


def test_draft_command_writes_own_wording_items_without_the_magazine_text(tmp_path, monkeypatch):
    import json
    from typer.testing import CliRunner
    from affairz_tools import cli

    class Fake:
        def draft_article(self, text, source_name, subjects):
            return {"headlineEn": "Own headline", "summaryEn": "Own summary", "contentEn": "Own body", "caType": "SCHEME_OR_POLICY", "likelyFormats": ["MULTIPLE_STATEMENTS"]}

    monkeypatch.setattr(cli, "get_provider", lambda settings: Fake())
    monkeypatch.setattr(cli, "pdf_text", lambda path: _doc())
    pdf = tmp_path / "mag.pdf"
    pdf.write_bytes(b"%PDF")
    out = tmp_path / "articles.json"
    result = CliRunner().invoke(cli.app, ["magazine", "draft", str(pdf), "--source", "Mag", "--url", "https://example.com/mag", "--published-at", "2026-01-31T00:00:00Z", "-o", str(out), "--limit", "2"])
    assert result.exit_code == 0, result.output
    doc = json.loads(out.read_text())
    assert len(doc["items"]) == 2
    raw = out.read_text()
    assert "sourceText" not in raw and "body text about the topic" not in raw
    assert doc["items"][0]["caType"] == "SCHEME_OR_POLICY" and doc["items"][0]["aiDrafted"] is True


def test_numbered_table_rows_do_not_break_the_outline_and_headings_may_lack_a_final_dot():
    text = f"""
 Table of Contents
1. POLITY ______ 3
------
1. POLITY AND GOVERNANCE
1.1. COMMISSION
{FILLER}
    1. Prudent Fiscal       •    Centre: reduce deficit
    2. Power Sector         •    Pursue privatisation
1.2. URBANISATION IN INDIA
{FILLER}
1.2.1 GENDER BUDGET
{FILLER}
1.3. FREEBIES
{FILLER}
"""
    assert [item["number"] for item in split_magazine(text)] == ["1.1", "1.2.1", "1.3"] or [item["number"] for item in split_magazine(text)] == ["1.1", "1.2", "1.2.1", "1.3"]
    assert "1.2.1" in [item["number"] for item in split_magazine(text)]
