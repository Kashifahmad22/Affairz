import csv
import json

from typer.testing import CliRunner

from affairz_tools import cli
from affairz_tools.pyq.key_map import MATCH_THRESHOLD, Q, carry_option, map_key, normalise, similarity

# Synthetic questions only: "Synthetic ..." text, no real exam content.
STEMS = [
    "Synthetic question about harbours and lighthouses of the imaginary coast",
    "Synthetic question about glaciers on the made-up northern ridge",
    "Synthetic question about orchards in the invented valley of Orlen",
    "Synthetic question about bridges between the fictional twin cities",
]
OPTS = [
    {"A": "Synthetic alpha harbour", "B": "Synthetic beta harbour", "C": "Synthetic gamma harbour", "D": "Synthetic delta harbour"},
    {"A": "Only 1", "B": "Only 2", "C": "Both 1 and 2", "D": "Neither 1 nor 2"},
    {"A": "Synthetic cedar", "B": "Synthetic maple", "C": "Synthetic birch", "D": "Synthetic larch"},
    {"A": "1, 2, 3, 4", "B": "4, 3, 2, 1", "C": "2, 1, 4, 3", "D": "3, 4, 1, 2"},
]


def _key():
    questions = {i + 1: Q(i + 1, STEMS[i], dict(OPTS[i])) for i in range(4)}
    answers = {1: "B", 2: "C", 3: "D", 4: "A"}
    return questions, answers


def test_normalise_and_similarity_ignore_spacing_and_punctuation():
    assert normalise("Both 1 and 2.") == "both1and2"
    assert similarity("Both 1 and 2", "Bothland2") > 0.8
    assert similarity("Only 1", "Only 2") < similarity("Only 1", "Only 1.")


def test_carries_answer_by_option_text_when_order_and_letters_differ():
    questions, answers = _key()
    shuffled = [
        Q(1, STEMS[2], {"A": "Synthetic larch", "B": "Synthetic birch", "C": "Synthetic maple", "D": "Synthetic cedar"}),  # key Q3, answer D (larch)
        Q(2, STEMS[0], {"A": "Synthetic delta harbour", "B": "Synthetic beta harbour", "C": "Synthetic alpha harbour", "D": "Synthetic gamma harbour"}),  # key Q1, answer B
        Q(3, STEMS[1], {"A": "Neither 1 nor 2", "B": "Both 1 and 2", "C": "Only 2", "D": "Only 1"}),  # key Q2, answer C (both)
    ]
    rows = {r.number: r for r in map_key(questions, answers, shuffled)}
    assert rows[1].answer == "A" and rows[1].key_number == 3
    assert rows[2].answer == "B" and rows[2].key_number == 1
    assert rows[3].answer == "B" and rows[3].key_number == 2
    assert all(r.score >= MATCH_THRESHOLD for r in rows.values())


def test_tolerates_ocr_noise_in_question_and_option_text():
    questions, answers = _key()
    noisy = [Q(7, STEMS[1].replace("glaciers", "g1aciers").replace("ridge", "rid ge"), {"A": "On1y 1", "B": "Only2", "C": "Bothland2", "D": "Neither 1 nor2"})]
    row = map_key(questions, answers, noisy)[0]
    assert row.number == 7 and row.key_number == 2 and row.answer == "C"


def test_unmatched_question_is_left_empty_with_a_note():
    questions, answers = _key()
    other = [Q(9, "Synthetic completely unrelated text about something else entirely", {"A": "x one", "B": "y two", "C": "z three", "D": "w four"})]
    row = map_key(questions, answers, other)[0]
    assert row.answer == "" and "no confident match" in row.note


def test_one_to_one_assignment_does_not_reuse_a_key_question():
    questions, answers = _key()
    twin = [Q(1, STEMS[0], dict(OPTS[0])), Q(2, STEMS[0], dict(OPTS[0]))]  # the same text twice: only one may take key Q1
    rows = map_key(questions, answers, twin)
    assert sum(1 for r in rows if r.answer) == 1


def test_ambiguous_option_text_is_left_empty():
    key_q = Q(1, STEMS[0], {"A": "Synthetic same", "B": "Synthetic same", "C": "Synthetic other", "D": "Synthetic more"})
    target = Q(1, STEMS[0], {"A": "Synthetic same", "B": "Synthetic same", "C": "Synthetic other", "D": "Synthetic more"})
    letter, note = carry_option(key_q, "A", target)
    assert letter in ("", "A", "B")  # never a letter from C or D
    assert letter != "" or "left empty" in note


def test_key_without_answer_is_reported():
    questions, _ = _key()
    rows = map_key(questions, {}, [Q(1, STEMS[0], dict(OPTS[0]))])
    assert rows[0].answer == "" and "no answer" in rows[0].note


def test_map_key_cli_writes_the_expected_csv(tmp_path):
    questions, answers = _key()
    (tmp_path / "key.csv.questions.json").write_text(json.dumps({"questions": {str(n): {"stem": q.stem, "options": q.options} for n, q in questions.items()}}))
    (tmp_path / "key.csv").write_text("question_number,answer,note\n" + "".join(f"{n},{a},\n" for n, a in answers.items()))
    items = [
        {"questionNumber": 11, "questionEn": STEMS[3], "options": [{"label": l, "textEn": t} for l, t in {"A": "3, 4, 1, 2", "B": "2, 1, 4, 3", "C": "4, 3, 2, 1", "D": "1, 2, 3, 4"}.items()]},
    ]
    (tmp_path / "import.json").write_text(json.dumps({"items": items}))
    out = tmp_path / "mapped.csv"
    result = CliRunner().invoke(cli.app, ["pyq", "map-key", "--key-questions", str(tmp_path / "key.csv.questions.json"), "--key", str(tmp_path / "key.csv"), "--import", str(tmp_path / "import.json"), "--out", str(out)])
    assert result.exit_code == 0, result.output
    rows = list(csv.DictReader(out.open()))
    assert list(rows[0].keys()) == ["question_number", "answer", "note"]
    assert rows[0]["question_number"] == "11" and rows[0]["answer"] == "D"  # key answer A "1, 2, 3, 4" sits at D here
