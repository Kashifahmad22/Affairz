from pathlib import Path

from ..hashing import sha256_file
from .parse import ParsedQuestion


def _item(q: ParsedQuestion, mains: bool, key: dict[int, str] | None, warnings: list[str]) -> dict:
    item: dict = {
        "questionNumber": q.number,
        "pageNumber": q.page,
        "format": "DESCRIPTIVE" if mains else "SINGLE_CORRECT",
        "extractionMethod": q.method,
        "extractionConfidence": q.confidence,
    }
    if q.question_en:
        item["questionEn"] = q.question_en
    if q.question_hi:
        item["questionHi"] = q.question_hi
    if mains:
        if q.marks:
            item["marks"] = q.marks
        if q.word_limit:
            item["wordLimit"] = q.word_limit
        return item
    options = []
    for o in q.options:
        option = {"label": o.label}
        if o.text_en:
            option["textEn"] = o.text_en
        if o.text_hi:
            option["textHi"] = o.text_hi
        options.append(option)
    parsed_labels = [o["label"] for o in options]
    if len(options) < 2:  # the import format needs 2-6 options; pad with label-only placeholders (no text invented)
        options += [{"label": label} for label in "ABCD" if label not in [o["label"] for o in options]]
        options.sort(key=lambda o: o["label"])
    item["options"] = options
    answer = (key or {}).get(q.number)
    if answer and answer not in parsed_labels:
        reason = "no options parsed" if not q.options else f"key answer {answer} is not among the parsed options"
        warnings.append(f"Q{q.number}: answer not applied, {reason}")
    elif answer:  # never invent or force an answer, nor attach one to placeholder options
        item["answerLabel"] = answer
    return item


def build_document(questions: list[ParsedQuestion], paper: dict, file: Path, key: dict[int, str] | None, warnings: list[str] | None = None) -> dict:
    """Build an import-format-v1 PYQ document. Prelims items are SINGLE_CORRECT; the reviewer reclassifies."""
    if key and paper.get("answerKeyKind", "NONE") == "NONE":
        raise ValueError("an answer key was supplied but paper.answerKeyKind is NONE")
    mains = paper["stage"] == "MAINS"
    warnings = warnings if warnings is not None else []
    return {
        "formatVersion": 1,
        "kind": "PYQ",
        "file": {"name": Path(file).name, "sha256": sha256_file(file)},
        "paper": paper,
        "items": [_item(q, mains, None if mains else key, warnings) for q in questions],
    }
