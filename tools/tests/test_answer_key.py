from affairz_tools.pdf.text import PageText
from affairz_tools.pyq.answer_key import parse_answer_key


def _page(text):
    return PageText(number=1, text=text, method="PDF_TEXT")


def test_answer_key_styles():
    assert parse_answer_key([_page("1 (c)\n2-b\n3. D")]) == {1: "C", 2: "B", 3: "D"}


def test_answer_key_multiple_pairs_per_line_and_pages():
    pages = [_page("Synthetic Answer Key\n1 (a)  2 (b)  3 (c)"), _page("4-d\n5. A")]
    assert parse_answer_key(pages) == {1: "A", 2: "B", 3: "C", 4: "D", 5: "A"}


def test_answer_key_ignores_noise():
    assert parse_answer_key([_page("Synthetic Series A\nPage 2 of 9")]) == {}


def test_multiple_series_are_parsed_separately():
    from affairz_tools.pyq.answer_key import parse_answer_key_full

    key = parse_answer_key_full([_page("Synthetic Key\nSeries A\n1 (a)\n2 (b)\nSeries B\n1 (c)\n2 (d)")])
    assert key.labels() == ["A", "B"]
    assert key.series["A"].answers == {1: "A", 2: "B"} and key.series["B"].answers == {1: "C", 2: "D"}


def test_conflicting_duplicates_in_one_series_are_not_applied():
    from affairz_tools.pyq.answer_key import parse_answer_key_full

    key = parse_answer_key_full([_page("Series A\n1 (a)\n2 (b)  2 (c)\n3 (d)  3 (d)")])
    series = key.series["A"]
    assert series.answers == {1: "A", 3: "D"} and series.conflicts == {2}
    assert any(w.startswith("Q2: conflicting answers") for w in series.warnings)


def test_header_like_text_is_not_an_answer():
    assert parse_answer_key([_page("Paper 12-A\nGS 1-A\nCode 7. B\n1 (c)")]) == {1: "C"}


def test_withdrawn_and_multiple_answer_markers_give_no_label():
    from affairz_tools.pyq.answer_key import parse_answer_key_full

    key = parse_answer_key_full([_page("1 (a)\n2 *\n3 --\n4-W\n5 (a/b)\n6 (W)")])
    series = key.series[None]
    assert series.answers == {1: "A"} and series.withdrawn == {2, 3, 4, 5, 6}
    assert "Q5: answer withdrawn/dropped in key" in series.warnings
