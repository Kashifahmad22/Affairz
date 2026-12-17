import csv
import re
from dataclasses import dataclass, field
from pathlib import Path

REQUIRED = ("question_number", "answer", "note")
MIN_COVERAGE = 0.8
_LETTER = re.compile(r"^[A-Da-d]$")


class KeyCsvError(Exception):
    def __init__(self, errors: list[str]):
        super().__init__("; ".join(errors))
        self.errors = errors


@dataclass
class KeyCsv:
    answers: dict[int, str] = field(default_factory=dict)  # only single A-D letters
    warnings: list[str] = field(default_factory=list)  # per question, each starts with 'Q<number>:'
    rows: int = 0


def _cell(row: dict, name: str) -> str:
    return (row.get(name) or "").strip()


def parse_key_csv(path: Path) -> KeyCsv:
    """Read a third-party answer key table (question_number,answer,note).

    Only a single letter A-D becomes an answer. An empty or any other value (for example 'B/C') leaves the
    question without an answer and adds a warning quoting the value and the note. Duplicate question numbers
    and unreadable rows are errors, because the key would be ambiguous.
    """
    key, errors, seen = KeyCsv(), [], set()
    with Path(path).open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        missing = [c for c in REQUIRED if c not in (reader.fieldnames or [])]
        if missing:
            raise KeyCsvError([f"answer key CSV is missing column(s): {', '.join(missing)} (expected a header row: {','.join(REQUIRED)})"])
        for line, row in enumerate(reader, start=2):
            if not any((value or "").strip() for value in row.values() if isinstance(value, str)):
                continue  # blank line
            raw_number = _cell(row, "question_number")
            if not raw_number.isdigit() or int(raw_number) < 1:
                errors.append(f"answer key CSV row {line}: question_number is not a positive whole number: {raw_number!r}")
                continue
            number = int(raw_number)
            if number in seen:
                errors.append(f"answer key CSV row {line}: question {number} appears more than once")
                continue
            seen.add(number)
            key.rows += 1
            value, note = _cell(row, "answer"), _cell(row, "note")
            if _LETTER.match(value):
                key.answers[number] = value.upper()
                if note:
                    key.warnings.append(f"Q{number}: key note on answer {value.upper()}: {note}")
            else:
                shown = f" (note: {note})" if note else ""
                key.warnings.append(f"Q{number}: answer not applied, key value {value!r} is not a single A-D letter{shown}")
    if errors:
        raise KeyCsvError(errors)
    if not key.rows:
        raise KeyCsvError([f"answer key CSV {Path(path).name} has no rows"])
    return key


def coverage_error(answered: int, total: int) -> str | None:
    """A key that answers under 80% of the paper is more likely the wrong file than a real key."""
    if total and answered / total < MIN_COVERAGE:
        return f"answer key answers only {answered} of {total} questions (under {int(MIN_COVERAGE * 100)}%); check it is the right key for this paper"
    return None
