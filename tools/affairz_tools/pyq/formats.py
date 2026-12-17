"""Rule-based detection of the question pattern from the printed wording. Deterministic: the commission's templates are fixed phrases."""
from __future__ import annotations

import re

_SPACE = re.compile(r"\s+")
_NUMBER_OPTION = re.compile(r"^\s*(?:only\s+|both\s+|neither\s+)?\d+(?:\s*(?:,|and|nor)\s*\d+)*(?:\s+only)?\s*\.?\s*$", re.IGNORECASE)


def detect_format(question: str, options: list[str]) -> str:
    """One of ASSERTION_REASON, MATCH_FOLLOWING, CHRONOLOGY, MULTIPLE_STATEMENTS or SINGLE_CORRECT, checked in that order."""
    text = _SPACE.sub(" ", (question or "")).lower()
    if "assertion" in text and "reason" in text:
        return "ASSERTION_REASON"
    if re.search(r"match (?:list|the following|the items|the pairs|column)|list[- ]?i\b|correctly matched|incorrectly matched|wrongly matched", text):
        return "MATCH_FOLLOWING"
    if re.search(r"chronolog|arrange the following|correct (?:sequence|order)|ascending order of|descending order of", text):
        return "CHRONOLOGY"
    numeric_options = sum(1 for option in options if _NUMBER_OPTION.match(option or "")) >= 2 and any(re.search(r"(?:,|and|nor|only)", option or "", re.IGNORECASE) or re.match(r"^\s*\d+\s*$", option or "") is None for option in options)
    if re.search(r"statements?\b", text) and re.search(r"correct|true|false|incorrect|wrong", text):
        return "MULTIPLE_STATEMENTS"
    if numeric_options and re.search(r"consider the following|above|given above", text):
        return "MULTIPLE_STATEMENTS"
    return "SINGLE_CORRECT"
