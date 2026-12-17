"""Carry an answer key from one booklet set of a paper to another set whose questions are in a different order.

The commission prints the same questions in several booklet codes, shuffled. A key read from one booklet
(see key_boxes.py) is mapped onto another booklet's extraction by matching question text, and the answer is
carried by OPTION TEXT, not by letter: the key's correct option is looked up among the target question's
options, which may be lettered differently. Nothing is emitted below a similarity threshold; the output is
a CSV for human review (question_number,answer,note) in the target's numbering.
"""

import csv
import json
import re
from collections import Counter
from dataclasses import dataclass, field
from difflib import SequenceMatcher
from itertools import permutations
from math import sqrt
from pathlib import Path

LETTERS = "ABCD"
MATCH_THRESHOLD = 0.62  # question-level similarity below this is not matched (see the report's score distribution)
OPTION_MIN = 0.55  # a carried option must be at least this similar to the key's correct option
OPTION_MARGIN = 0.08  # ... and beat every other target option by this much


def normalise(text: str) -> str:
    """Lower-case letters and digits only, so OCR spacing and punctuation noise does not matter."""
    return re.sub(r"[^a-z0-9]+", "", (text or "").lower())


def _trigrams(text: str) -> Counter:
    return Counter(text[i : i + 3] for i in range(max(len(text) - 2, 0)))


def _cosine(a: Counter, b: Counter) -> float:
    if not a or not b:
        return 0.0
    dot = sum(v * b.get(k, 0) for k, v in a.items())
    return dot / (sqrt(sum(v * v for v in a.values())) * sqrt(sum(v * v for v in b.values())))


def similarity(a: str, b: str) -> float:
    """Similarity of two short texts in 0..1 after normalisation (SequenceMatcher ratio)."""
    na, nb = normalise(a), normalise(b)
    if not na and not nb:
        return 1.0
    if not na or not nb:
        return 0.0
    return SequenceMatcher(None, na, nb, autojunk=False).ratio()


@dataclass
class Q:
    number: int
    stem: str
    options: dict[str, str]  # letter -> text

    @property
    def text(self) -> str:
        return normalise(self.stem) + "|" + "|".join(sorted(normalise(v) for v in self.options.values()))


@dataclass
class MapRow:
    number: int
    answer: str = ""
    note: str = ""
    key_number: int | None = None
    score: float = 0.0
    carried: bool = False
    extra: dict = field(default_factory=dict)


def load_key_questions(path: Path) -> dict[int, Q]:
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    out = {}
    for number, q in (data.get("questions") or {}).items():
        out[int(number)] = Q(int(number), q.get("stem", ""), {k: v for k, v in (q.get("options") or {}).items()})
    return out


def load_key_answers(path: Path) -> dict[int, str]:
    answers = {}
    with Path(path).open(encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            number, value = (row.get("question_number") or "").strip(), (row.get("answer") or "").strip().upper()
            if number.isdigit() and value in tuple(LETTERS):
                answers[int(number)] = value
    return answers


def load_import_questions(path: Path) -> list[Q]:
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    items = data["items"] if isinstance(data, dict) else data
    out = []
    for item in items:
        options = {(o.get("label") or LETTERS[i]).upper(): o.get("textEn") or "" for i, o in enumerate(item.get("options") or [])}
        out.append(Q(int(item["questionNumber"]), item.get("questionEn") or "", options))
    return out


def score_matrix(targets: list[Q], keys: list[Q], top: int = 6) -> dict[tuple[int, int], float]:
    """Question similarity for the best few candidates of each target (trigram cosine pre-filter, then SequenceMatcher)."""
    key_tri = {k.number: _trigrams(k.text) for k in keys}
    scores: dict[tuple[int, int], float] = {}
    for t in targets:
        tri = _trigrams(t.text)
        ranked = sorted(keys, key=lambda k: -_cosine(tri, key_tri[k.number]))[:top]
        for k in ranked:
            ratio = SequenceMatcher(None, t.text, k.text, autojunk=False).ratio()
            scores[(t.number, k.number)] = 0.5 * ratio + 0.5 * _cosine(tri, key_tri[k.number])
    return scores


def assign(scores: dict[tuple[int, int], float]) -> dict[int, tuple[int, float, float]]:
    """One-to-one greedy assignment by descending score: target number -> (key number, score, runner-up score)."""
    best_other: dict[int, list[float]] = {}
    for (t, _k), v in scores.items():
        best_other.setdefault(t, []).append(v)
    taken_t, taken_k, out = set(), set(), {}
    for (t, k), v in sorted(scores.items(), key=lambda kv: -kv[1]):
        if t in taken_t or k in taken_k:
            continue
        taken_t.add(t)
        taken_k.add(k)
        others = sorted(best_other[t], reverse=True)
        runner = next((x for x in others if x != v), 0.0)
        out[t] = (k, v, runner)
    return out


def carry_option(key_q: Q, key_letter: str, target: Q) -> tuple[str, str]:
    """(target letter, note) for the key's correct option, found by option text among the target's options."""
    correct = key_q.options.get(key_letter, "")
    letters = [l for l in LETTERS if target.options.get(l, "").strip()]
    if len(letters) < 2:
        return "", "target options not read; answer left empty"
    if correct.strip():
        sims = sorted(((similarity(correct, target.options[l]), l) for l in letters), reverse=True)
        top, second = sims[0], (sims[1] if len(sims) > 1 else (0.0, ""))
        if top[0] >= OPTION_MIN and top[0] - second[0] >= OPTION_MARGIN:
            note = "" if top[0] >= 0.8 else f"option matched by text at {top[0]:.2f}"
            return top[1], note
        # the correct option text alone is ambiguous: use the best whole-question option assignment
        pairing = best_option_pairing(key_q, target)
        if pairing and pairing.get(key_letter) and pairing_quality(key_q, target, pairing, key_letter) >= OPTION_MIN:
            return pairing[key_letter], f"option matched by whole-set assignment (text similarity {top[0]:.2f} vs {second[0]:.2f})"
        return "", f"correct option text matches no target option confidently (best {top[0]:.2f}, next {second[0]:.2f}); answer left empty"
    pairing = best_option_pairing(key_q, target)
    if pairing and all(similarity(key_q.options.get(k, ""), target.options.get(v, "")) >= OPTION_MIN for k, v in pairing.items() if key_q.options.get(k)):
        return pairing.get(key_letter, ""), "key option text not read; carried by whole-set assignment"
    return "", "key option text not read; answer left empty"


def best_option_pairing(key_q: Q, target: Q) -> dict[str, str] | None:
    ks = [l for l in LETTERS if l in key_q.options]
    ts = [l for l in LETTERS if l in target.options]
    if len(ks) != 4 or len(ts) != 4:
        return None
    best, best_score = None, -1.0
    for perm in permutations(ts):
        score = sum(similarity(key_q.options[k], target.options[t]) for k, t in zip(ks, perm))
        if score > best_score:
            best, best_score = dict(zip(ks, perm)), score
    return best


def pairing_quality(key_q: Q, target: Q, pairing: dict[str, str], letter: str) -> float:
    return similarity(key_q.options.get(letter, ""), target.options.get(pairing[letter], ""))


def map_key(key_questions: dict[int, Q], key_answers: dict[int, str], targets: list[Q]) -> list[MapRow]:
    scores = score_matrix(targets, list(key_questions.values()))
    matched = assign(scores)
    rows = []
    for t in sorted(targets, key=lambda q: q.number):
        row = MapRow(number=t.number)
        got = matched.get(t.number)
        if not got or got[1] < MATCH_THRESHOLD:
            sc = got[1] if got else 0.0
            row.score = sc
            row.note = f"no confident match to a key question (best {sc:.2f} < {MATCH_THRESHOLD}); answer left empty"
            rows.append(row)
            continue
        k, sc, runner = got
        row.key_number, row.score = k, sc
        base = f"matched key Q{k} at {sc:.2f}"
        if sc - runner < 0.05:
            base += f" (runner-up {runner:.2f})"
        letter = key_answers.get(k)
        if not letter:
            row.note = f"{base}; the key has no answer for Q{k}"
        else:
            target_letter, why = carry_option(key_questions[k], letter, t)
            row.answer, row.carried = target_letter, bool(target_letter)
            row.note = "; ".join(x for x in (base, f"key letter {letter}" + (f" -> {target_letter}" if target_letter else ""), why) if x)
        rows.append(row)
    return rows


def write_mapped_csv(rows: list[MapRow], path: Path) -> None:
    with Path(path).open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(("question_number", "answer", "note"))
        for r in rows:
            writer.writerow((r.number, r.answer, r.note))
