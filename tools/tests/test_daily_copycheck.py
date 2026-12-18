from affairz_tools.daily_copycheck import find_copies

PAPER = "The Speaker of the House has the final say on disqualification under the Tenth Schedule of the Constitution."


def test_detects_verbatim_run():
    doc = {"items": [{"summaryEn": "The Speaker of the House has the final say on disqualification, it says."}]}
    assert find_copies(doc, PAPER, 8)


def test_allows_reworded_text():
    doc = {"items": [{"summaryEn": "Presiding officers decide defection cases, subject to judicial review."}]}
    assert not find_copies(doc, PAPER, 8)
