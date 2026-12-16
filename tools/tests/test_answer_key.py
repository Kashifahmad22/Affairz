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
