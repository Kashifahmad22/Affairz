import csv
from pathlib import Path

LABELS = ("A", "B", "C", "D")


def _int(value: str) -> int | None:
    value = (value or "").strip()
    return int(value) if value else None


def pyq_csv_to_document(csv_path: Path, paper: dict) -> dict:
    """Convert a UTF-8 PYQ CSV into an import-format-v1 PYQ document."""
    items = []
    with Path(csv_path).open(encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            item: dict = {
                "questionNumber": int(row["question_number"]),
                "format": (row.get("format") or "").strip() or "SINGLE_CORRECT",
                "extractionMethod": "MANUAL",
            }
            for key, field in (("page_number", "pageNumber"), ("marks", "marks"), ("word_limit", "wordLimit")):
                number = _int(row.get(key, ""))
                if number is not None:
                    item[field] = number
            for key, field in (("question_en", "questionEn"), ("question_hi", "questionHi")):
                text = (row.get(key) or "").strip()
                if text:
                    item[field] = text
            options = []
            for label in LABELS:
                en = (row.get(f"option_{label.lower()}_en") or "").strip()
                hi = (row.get(f"option_{label.lower()}_hi") or "").strip()
                if not en and not hi:
                    continue
                option = {"label": label}
                if en:
                    option["textEn"] = en
                if hi:
                    option["textHi"] = hi
                options.append(option)
            if options:
                item["options"] = options
            answer = (row.get("answer") or "").strip()
            if answer:
                item["answerLabel"] = answer
            items.append(item)
    return {"formatVersion": 1, "kind": "PYQ", "paper": paper, "items": items}
