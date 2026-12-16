import re

from ..pdf.text import PageText

PAIR = re.compile(r"(?<![\w])(\d{1,3})\s*(?:\(\s*([A-Da-d])\s*\)|[-.:–]\s*([A-Da-d])(?![\w]))")


def parse_answer_key(pages: list[PageText]) -> dict[int, str]:
    """Map question number to upper-cased answer label ('1 (c)', '1-c', '1. C'). First occurrence wins."""
    key: dict[int, str] = {}
    for page in pages:
        for match in PAIR.finditer(page.text):
            key.setdefault(int(match.group(1)), (match.group(2) or match.group(3)).upper())
    return key
