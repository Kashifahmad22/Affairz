import csv
import json

from PIL import Image, ImageDraw

from affairz_tools.pyq.key_boxes import (
    KeyRow,
    PageRead,
    Word,
    _option_markers,
    _question_markers,
    assign_numbers,
    boxed_letters,
    decide,
    find_blocks,
    pen_mask,
    ring_scores,
    split_question,
    write_outputs,
)

# Synthetic fixtures only: drawn rectangles and made-up words; no real exam text or scans.


def _w(text, x, y, h=30):
    return Word(text, x, y, x + 12 * len(text), y + h, 90.0)


def test_option_markers_tolerate_ocr_noise():
    words = [_w("(a)", 10, 10), _w("'(b)", 10, 50), _w("_(d)", 10, 90), _w("(@)", 10, 130), _w("©", 10, 170), _w("Synthetic", 10, 210)]
    assert [l for l, _ in _option_markers(words)] == ["A", "B", "D", "A", "C"]


def test_question_markers_keep_only_the_left_margin_and_need_text_after():
    words = [_w("1.", 100, 100), _w("Synthetic", 160, 100), _w("1.", 200, 200), _w("Synthetic", 260, 200), _w("2.", 100, 400), _w("Synthetic", 160, 400), _w("9.", 100, 900)]
    found = _question_markers(words, 80, 600, 1000)
    assert [n for _, n in found] == [1, 2]  # the indented statement number and the marker with no text after it are dropped


def _options_page(boxed):
    """A synthetic list of four options (words as given to OCR) with a pen rectangle round one of them."""
    words, y = [], 100
    for letter in "abcd":
        words += [_w(f"({letter})", 100, y), _w("Synthetic", 200, y), _w("option", 340, y)]
        y += 60
    image = Image.new("L", (900, 500), 255)
    d = ImageDraw.Draw(image)
    for w in words:  # printed text: dark blobs where the words are
        d.rectangle([w.x0, w.y0 + 8, w.x1, w.y1 - 8], fill=0)
    if boxed is not None:
        top = 100 + 60 * "abcd".index(boxed)
        x0, y0, x1, y1 = 85, top - 10, 520, top + 40
        d.line([(x0, y0), (x1, y0 + 4), (x1, y1), (x0, y1 - 3), (x0, y0)], fill=0, width=7)
    return image, words


def test_ring_scores_pick_the_boxed_option_only():
    for boxed in "abcd":
        image, words = _options_page(boxed)
        pen = pen_mask(image, words)
        block = find_blocks(words)[0]
        scores = ring_scores(pen, block, 600)
        assert boxed_letters(scores) == [boxed.upper()], scores


def test_no_pen_means_no_box():
    image, words = _options_page(None)
    scores = ring_scores(pen_mask(image, words), find_blocks(words)[0], 600)
    assert boxed_letters(scores) == []


def test_two_equally_boxed_options_are_both_reported():
    assert boxed_letters({"A": 0.9, "B": 0.85, "C": 0.1, "D": 0.0}) == ["A", "B"]
    assert boxed_letters({"A": 0.9, "B": 0.5}) == ["A"]


def test_split_question_grid_and_list_layouts():
    grid = [_w("Synthetic", 10, 10), _w("stem", 120, 10), _w("(a)", 10, 100), _w("one", 60, 100), _w("(b)", 300, 100), _w("two", 350, 100), _w("(c)", 10, 140), _w("three", 60, 140), _w("(d)", 300, 142), _w("four", 350, 142)]
    stem, options = split_question(grid)
    assert stem == "Synthetic stem" and options == {"A": "one", "B": "two", "C": "three", "D": "four"}
    listed = [_w("Synthetic", 10, 10), _w("(a)", 10, 100), _w("alpha", 60, 100), _w("(b)", 10, 140), _w("beta", 60, 140), _w("wrapped", 60, 180), _w("(c)", 10, 220), _w("gamma", 60, 220), _w("(d)", 10, 260), _w("delta", 60, 260)]
    _, options = split_question(listed)
    assert options["B"] == "beta wrapped" and options["D"] == "delta"


def test_decide_never_guesses():
    assert decide(["B"], ["B"]) == ("B", "confident", "")
    assert decide(["B"], ["C"])[0] == "" and "disagree" in decide(["B"], ["C"])[2]
    answer, status, note = decide(["B"], [])
    assert (answer, status) == ("B", "one-column") and "English column only" in note
    assert decide([], ["D"])[:2] == ("D", "one-column")
    assert decide([], [])[0] == "" and "no box" in decide([], [])[2]
    assert decide(["A", "B"], ["A"])[0] == "" and decide(["?"], ["A"])[0] == ""
    assert decide(["C"], None)[1] == "one-column"


def _q(read, eng, hin):
    return {"number": None, "read": read, "english": eng, "hindi": hin, "stem": "Synthetic stem", "options": {"A": "x"}, "y": 0}


def test_assign_numbers_uses_reads_repairs_misreads_and_reports_gaps():
    pages = [PageRead(2, [_q(1, ["A"], ["A"]), _q(2, ["B"], ["B"]), _q(99, ["C"], ["C"]), _q(5, ["D"], ["D"])])]
    rows = assign_numbers(pages)
    assert [r.number for r in rows] == [1, 2, 3, 5]  # 99 is a misread: sequence says 3; 5 leaves a visible gap at 4
    assert "sequence says 3" in rows[2].note and "gap" in rows[3].note


def test_write_outputs_columns_and_sidecar(tmp_path):
    rows = [KeyRow(1, "A", "", "confident", page=2, stem="Synthetic stem", options={"A": "x", "B": "y"}), KeyRow(2, "", "no box found in either column; answer left empty", "blank", page=2)]
    csv_path, sidecar = write_outputs(rows, tmp_path / "key.csv", {"series": "D"})
    with csv_path.open() as handle:
        reader = csv.DictReader(handle)
        assert reader.fieldnames == ["question_number", "answer", "note"]
        got = list(reader)
    assert got[0]["answer"] == "A" and got[1]["answer"] == ""
    side = json.loads(sidecar.read_text())
    assert side["questions"]["1"]["options"] == {"A": "x", "B": "y"} and side["meta"]["series"] == "D"
