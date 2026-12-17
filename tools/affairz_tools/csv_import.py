import csv
from pathlib import Path

LABELS = ("A", "B", "C", "D")
REQUIRED = ("question_number", "format")
INT_COLUMNS = (("question_number", "questionNumber"), ("page_number", "pageNumber"), ("marks", "marks"), ("word_limit", "wordLimit"))
ANSWER_KEY_KINDS = ("PROVISIONAL", "FINAL", "UNOFFICIAL", "NONE")


class CsvImportError(ValueError):
    def __init__(self, errors: list[str]):
        super().__init__("; ".join(errors))
        self.errors = errors


def _text(row: dict, key: str) -> str:
    return (row.get(key) or "").strip()


def pyq_csv_to_document(csv_path: Path, paper: dict) -> dict:
    """Convert a UTF-8 PYQ CSV into an import-format-v1 PYQ document.

    Collects all row-scoped errors and raises CsvImportError before returning anything.
    If any row has an answer, paper['answerKeyKind'] must not be NONE/unset.
    """
    errors: list[str] = []
    items = []
    mains = str(paper.get("stage", "")).upper() == "MAINS"
    any_answer = False
    with Path(csv_path).open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        missing = [c for c in REQUIRED if c not in (reader.fieldnames or [])]
        if missing:
            raise CsvImportError([f"missing column(s): {', '.join(missing)}"])
        for line, row in enumerate(reader, start=2):
            item: dict = {"extractionMethod": "MANUAL"}
            for key, field in INT_COLUMNS:
                raw = _text(row, key)
                if not raw:
                    if key == "question_number":
                        errors.append(f"row {line} ({key}): required")
                    continue
                try:
                    item[field] = int(raw)
                except ValueError:
                    errors.append(f"row {line} ({key}): not a whole number: {raw!r}")
            item["format"] = _text(row, "format").upper() or ("DESCRIPTIVE" if mains else "SINGLE_CORRECT")
            if mains and item["format"] != "DESCRIPTIVE":
                errors.append(f"row {line} (format): Mains questions must be DESCRIPTIVE")
            for key, field in (("question_en", "questionEn"), ("question_hi", "questionHi")):
                if _text(row, key):
                    item[field] = _text(row, key)
            options = []
            for label in LABELS:
                en, hi = _text(row, f"option_{label.lower()}_en"), _text(row, f"option_{label.lower()}_hi")
                if not en and not hi:
                    continue
                option = {"label": label}
                if en:
                    option["textEn"] = en
                if hi:
                    option["textHi"] = hi
                options.append(option)
            if mains and options:
                errors.append(f"row {line} (option columns): Mains questions are descriptive and cannot have options")
            elif options:
                item["options"] = options
            answer = _text(row, "answer").upper()
            if mains and answer:
                errors.append(f"row {line} (answer): Mains questions are descriptive and cannot have an answer")
                answer = ""
            if answer:
                item["answerLabel"] = answer
                any_answer = True
            items.append(item)
    if any_answer and paper.get("answerKeyKind", "NONE") == "NONE":
        errors.append("answers present: pass --answer-key-kind PROVISIONAL, FINAL or UNOFFICIAL")
    if errors:
        raise CsvImportError(errors)
    return {"formatVersion": 1, "kind": "PYQ", "paper": paper, "items": items}
